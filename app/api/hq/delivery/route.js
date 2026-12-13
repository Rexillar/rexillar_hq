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
    const { repo, allowed } = await resolveReadTarget(session, activeOrg, (new URL(request.url).searchParams.get('repo') || '').replace(/[^a-zA-Z0-9_.-]/g, ''));
    const [orgRepos, runsRes, releasesRes] = await Promise.all([
      allowed.map(name => ({ name })),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/actions/runs?per_page=20`).catch(() => ({ workflow_runs: [] })),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/releases?per_page=10`).catch(() => []),
    ]);

    const runs = (runsRes?.workflow_runs || []).map(r => ({
      id: r.id,
      name: r.name,
      status: r.status,
      conclusion: r.conclusion || r.status,
      branch: r.head_branch,
      sha: r.head_sha?.slice(0, 7) || '',
      event: r.event,
      createdAt: r.created_at,
      url: r.html_url,
    }));

    const releases = (Array.isArray(releasesRes) ? releasesRes : []).map(rel => ({
      id: rel.id,
      tagName: rel.tag_name,
      name: rel.name || rel.tag_name,
      prerelease: Boolean(rel.prerelease),
      draft: Boolean(rel.draft),
      publishedAt: rel.published_at || rel.created_at,
      author: rel.author?.login || '',
      url: rel.html_url,
    }));

    return NextResponse.json({
      success: true,
      data: {
        repository: `${activeOrg}/${repo}`,
        repoName: repo,
        availableRepos: orgRepos.map(r => r.name),
        runs,
        releases,
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
