import { resolveReadTarget } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { scanRepositoryArchitecture } from '@/lib/architecture/scanner';
import { getActiveOrg, getDefaultRepo, github, memberFor, requireMaintainer } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import ArchitectureSnapshot from '@/models/ArchitectureSnapshot';

export const runtime = 'nodejs';

async function buildModeGraph(baseGraph, orgName, repoName, mode) {
  if (mode === 'tech-stack') return baseGraph;

  if (mode === 'system') {
    const groups = ['Client', 'Backend', 'Data', 'Third-party services'];
    const nodes = baseGraph.nodes.filter(n => groups.includes(n.category));
    const ids = new Set(nodes.map(n => n.id));
    return {
      ...baseGraph,
      mode,
      groups,
      nodes,
      edges: baseGraph.edges.filter(e => ids.has(e.source) && ids.has(e.target)),
    };
  }

  if (mode === 'dependency') {
    const pkgFile = await github(`/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/contents/package.json`).catch(() => null);
    const pkg = pkgFile?.content ? JSON.parse(Buffer.from(pkgFile.content, 'base64').toString('utf8')) : {};
    const deps = Object.entries(pkg.dependencies || {}).slice(0, 14);
    const nodes = [
      {
        id: 'pkg-root',
        name: pkg.name || repoName,
        category: 'Backend',
        evidencePath: 'package.json',
        manifestDeclaration: `version: ${pkg.version || '1.0.0'}`,
        repository: baseGraph.repository,
        commitSha: baseGraph.commitSha,
        version: pkg.version || '1.0.0',
        confidence: 'high',
        roleDescription: 'Root workspace package manifest.',
        githubUrl: `https://github.com/${orgName}/${repoName}/blob/${baseGraph.commitSha}/package.json`,
      },
      ...deps.map(([dep, ver]) => ({
        id: `dep-${dep}`,
        name: dep,
        category: dep.startsWith('@radix-ui') || dep === 'motion' || dep === 'recharts' || dep === '@xyflow/react' ? 'Client' : 'Third-party services',
        evidencePath: 'package.json',
        manifestDeclaration: `"${dep}": "${ver}"`,
        repository: baseGraph.repository,
        commitSha: baseGraph.commitSha,
        version: String(ver),
        confidence: 'high',
        roleDescription: `Runtime dependency declared in package.json.`,
        githubUrl: `https://github.com/${orgName}/${repoName}/blob/${baseGraph.commitSha}/package.json`,
      })),
    ];
    const edges = deps.map(([dep]) => ({
      id: `pkg-root->dep-${dep}`,
      source: 'pkg-root',
      target: `dep-${dep}`,
      label: 'depends on',
    }));
    return { ...baseGraph, mode, groups: ['Backend', 'Client', 'Third-party services'], nodes, edges };
  }

  if (mode === 'code') {
    const treeRes = await github(`/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/git/trees/HEAD?recursive=1`).catch(() => ({ tree: [] }));
    const topDirs = new Map();
    for (const item of treeRes?.tree || []) {
      const root = item.path.split('/')[0];
      if (!root.startsWith('.')) {
        topDirs.set(root, (topDirs.get(root) || 0) + (item.type === 'blob' ? 1 : 0));
      }
    }
    const entries = Array.from(topDirs.entries()).slice(0, 12);
    const nodes = entries.map(([dir, count]) => ({
      id: `dir-${dir}`,
      name: `${dir}/`,
      category: dir === 'app' || dir === 'components' ? 'Client' : dir === 'lib' || dir === 'models' ? 'Backend' : 'Delivery',
      evidencePath: dir,
      manifestDeclaration: `${count} files in ${dir}/`,
      repository: baseGraph.repository,
      commitSha: baseGraph.commitSha,
      version: `${count} files`,
      confidence: 'high',
      roleDescription: `Top-level repository module directory.`,
      githubUrl: `https://github.com/${orgName}/${repoName}/tree/${baseGraph.commitSha}/${dir}`,
    }));
    const edges = [];
    const has = id => nodes.some(n => n.id === id);
    if (has('dir-app') && has('dir-components')) edges.push({ id: 'app->comp', source: 'dir-app', target: 'dir-components', label: 'renders' });
    if (has('dir-app') && has('dir-lib')) edges.push({ id: 'app->lib', source: 'dir-app', target: 'dir-lib', label: 'calls' });
    if (has('dir-app') && has('dir-models')) edges.push({ id: 'app->models', source: 'dir-app', target: 'dir-models', label: 'queries' });
    return { ...baseGraph, mode, groups: ['Client', 'Backend', 'Delivery'], nodes, edges };
  }

  // mode === 'impact' (recent commit touched files mapped to layers)
  const commits = await github(`/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/commits?per_page=1`).catch(() => []);
  const latestSha = commits?.[0]?.sha;
  const detail = latestSha ? await github(`/repos/${encodeURIComponent(orgName)}/${encodeURIComponent(repoName)}/commits/${latestSha}`).catch(() => null) : null;
  const files = (detail?.files || []).slice(0, 12);
  const nodes = files.map((f, idx) => ({
    id: `impact-${idx}`,
    name: f.filename.split('/').pop(),
    category: f.filename.startsWith('components/') || f.filename.startsWith('app/') ? 'Client' : f.filename.startsWith('models/') ? 'Data' : 'Backend',
    evidencePath: f.filename,
    manifestDeclaration: `${f.status} (+${f.additions} / -${f.deletions})`,
    repository: baseGraph.repository,
    commitSha: latestSha ? latestSha.slice(0, 7) : baseGraph.commitSha,
    version: f.status,
    confidence: 'high',
    roleDescription: `Modified in latest commit (${detail?.commit?.message?.split('\n')[0] || 'HEAD'}).`,
    githubUrl: `https://github.com/${orgName}/${repoName}/blob/${latestSha || 'HEAD'}/${f.filename}`,
  }));
  return { ...baseGraph, mode, groups: ['Client', 'Backend', 'Data'], nodes, edges: [] };
}

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    await memberFor(session);

    const activeOrg = await getActiveOrg();
    const params = new URL(request.url).searchParams;
    const { repo } = await resolveReadTarget(session, activeOrg, (params.get('repo') || '').replace(/[^a-zA-Z0-9_.-]/g, ''));
    const mode = params.get('mode') || 'tech-stack';

    const [baseGraph, snapshots] = await Promise.all([
      scanRepositoryArchitecture(repo, activeOrg),
      ArchitectureSnapshot.find({ organization: activeOrg, repository: `${activeOrg}/${repo}` })
        .select('commitSha mode nodeCount edgeCount createdAt')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    const graph = await buildModeGraph(baseGraph, activeOrg, repo, mode);
    return NextResponse.json({ success: true, data: { ...graph, snapshots } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}

export async function POST(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    await requireMaintainer(session);
    const body = await request.json();

    const activeOrg = await getActiveOrg();
    const snapshot = await ArchitectureSnapshot.create({
      organization: activeOrg,
      repository: String(body.repository || `${activeOrg}/${await getDefaultRepo(activeOrg)}`),
      commitSha: String(body.commitSha || 'HEAD'),
      mode: String(body.mode || 'tech-stack'),
      nodeCount: Array.isArray(body.nodes) ? body.nodes.length : 0,
      edgeCount: Array.isArray(body.edges) ? body.edges.length : 0,
      nodes: Array.isArray(body.nodes) ? body.nodes : [],
      edges: Array.isArray(body.edges) ? body.edges : [],
      createdBy: session.userId,
    });

    return NextResponse.json({ success: true, data: snapshot }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
