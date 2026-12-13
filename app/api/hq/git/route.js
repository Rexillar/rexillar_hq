import { resolveReadTarget } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getActiveOrg, github, memberFor } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';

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
    const branchParam = (params.get('branch') || '').replace(/[^a-zA-Z0-9_./-]/g, '');

    const [orgRepos, branches, tags] = await Promise.all([
      allowed.map(name => ({ name })),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/branches?per_page=50`).catch(() => []),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/tags?per_page=20`).catch(() => []),
    ]);

    const branchList = Array.isArray(branches) ? branches : [];
    const activeBranch = branchParam || branchList[0]?.name || 'main';

    const rawCommits = await github(
      `/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(activeBranch)}&per_page=40`,
    ).catch(() => []);

    const branchHeads = new Map();
    for (const b of branchList) {
      if (b.commit?.sha) {
        const list = branchHeads.get(b.commit.sha) || [];
        list.push(b.name);
        branchHeads.set(b.commit.sha, list);
      }
    }

    const commits = (Array.isArray(rawCommits) ? rawCommits : []).map(c => ({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: c.commit?.message || '',
      headline: (c.commit?.message || '').split('\n')[0],
      authorName: c.commit?.author?.name || c.author?.login || 'Unknown',
      authorLogin: c.author?.login || '',
      date: c.commit?.author?.date || '',
      parents: (c.parents || []).map(p => p.sha),
      branches: branchHeads.get(c.sha) || [],
      url: c.html_url,
    }));

    return NextResponse.json({
      success: true,
      data: {
        repository: `${activeOrg}/${repo}`,
        repoName: repo,
        branch: activeBranch,
        availableRepos: orgRepos.map(r => r.name),
        branches: branchList.map(b => ({ name: b.name, sha: b.commit?.sha || '', protected: Boolean(b.protected) })),
        tags: (Array.isArray(tags) ? tags : []).map(t => ({ name: t.name, sha: t.commit?.sha || '' })),
        commits,
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
