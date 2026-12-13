import { resolveReadTarget } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { analyzeChangeImpact, diffArchitectureSnapshots } from '@/lib/architecture/impact';
import { scanRepositoryArchitecture } from '@/lib/architecture/scanner';
import { getActiveOrg, github, memberFor } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import ArchitectureSnapshot from '@/models/ArchitectureSnapshot';

export const runtime = 'nodejs';

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    await memberFor(session);

    const activeOrg = await getActiveOrg();
    const params = new URL(request.url).searchParams;
    const { repo, allowed } = await resolveReadTarget(session, activeOrg, (params.get('repo') || '').replace(/[^a-zA-Z0-9_.-]/g, ''));
    const prNumber = params.get('pr') ? Number(params.get('pr')) : null;
    const shaParam = (params.get('sha') || '').replace(/[^a-fA-F0-9]/g, '');

    const [orgRepos, recentCommits, openPrs, arch] = await Promise.all([
      allowed.map(name => ({ name })),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/commits?per_page=15`).catch(() => []),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/pulls?state=open&per_page=15`).catch(() => []),
      scanRepositoryArchitecture(repo, activeOrg).catch(() => ({ nodes: [], edges: [], commitSha: 'main' })),
    ]);

    let targetTitle = '';
    let targetSha = shaParam || recentCommits?.[0]?.sha || arch.commitSha || 'HEAD';
    let targetUrl = `https://github.com/${activeOrg}/${repo}`;
    let changedFiles = [];
    let prMeta = null;

    if (prNumber && Number.isFinite(prNumber)) {
      const [prDetail, prFiles] = await Promise.all([
        github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/pulls/${prNumber}`).catch(() => null),
        github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/pulls/${prNumber}/files?per_page=100`).catch(() => []),
      ]);
      if (prDetail) {
        targetTitle = `PR #${prDetail.number} · ${prDetail.title}`;
        targetSha = prDetail.head?.sha || targetSha;
        targetUrl = prDetail.html_url || targetUrl;
        prMeta = {
          number: prDetail.number,
          state: prDetail.state,
          mergeableState: prDetail.mergeable_state || 'unknown',
          headRef: prDetail.head?.ref,
          baseRef: prDetail.base?.ref,
        };
      }
      changedFiles = Array.isArray(prFiles)
        ? prFiles.map(f => ({ filename: f.filename, status: f.status, additions: f.additions, deletions: f.deletions }))
        : [];
    } else if (targetSha && targetSha !== 'HEAD') {
      const commitDetail = await github(
        `/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(targetSha)}`,
      ).catch(() => null);
      if (commitDetail) {
        targetTitle = `${commitDetail.sha.slice(0, 7)} · ${(commitDetail.commit?.message || '').split('\n')[0]}`;
        targetUrl = commitDetail.html_url || targetUrl;
        changedFiles = Array.isArray(commitDetail.files)
          ? commitDetail.files.map(f => ({ filename: f.filename, status: f.status, additions: f.additions, deletions: f.deletions }))
          : [];
      }
    }

    const checkRunsRes = targetSha && targetSha !== 'HEAD'
      ? await github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(targetSha)}/check-runs`).catch(() => null)
      : null;

    const checks = Array.isArray(checkRunsRes?.check_runs)
      ? checkRunsRes.check_runs.slice(0, 12).map(c => ({
          name: c.name,
          status: c.status,
          conclusion: c.conclusion,
          url: c.html_url,
        }))
      : [];

    const report = analyzeChangeImpact({
      files: changedFiles,
      nodes: arch.nodes || [],
      edges: arch.edges || [],
    });

    const latestSnapshot = await ArchitectureSnapshot.findOne({ organization: activeOrg, repository: repo })
      .sort({ createdAt: -1 })
      .lean()
      .catch(() => null);

    const evolution = latestSnapshot
      ? diffArchitectureSnapshots(latestSnapshot.nodes || [], arch.nodes || [])
      : { added: [], removed: [], versionChanged: [] };

    return NextResponse.json({
      success: true,
      data: {
        organization: activeOrg,
        repository: repo,
        availableRepos: orgRepos.map(r => r.name),
        recentCommits: Array.isArray(recentCommits)
          ? recentCommits.map(c => ({
              sha: c.sha,
              shortSha: c.sha.slice(0, 7),
              message: (c.commit?.message || '').split('\n')[0],
              author: c.author?.login || c.commit?.author?.name || 'unknown',
            }))
          : [],
        openPrs: Array.isArray(openPrs)
          ? openPrs.map(p => ({ number: p.number, title: p.title, author: p.user?.login || 'unknown' }))
          : [],
        target: {
          kind: prNumber ? 'pull_request' : 'commit',
          title: targetTitle || `${repo} (${targetSha.slice(0, 7)})`,
          sha: targetSha,
          url: targetUrl,
          pr: prMeta,
        },
        checks,
        report,
        evolution,
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
