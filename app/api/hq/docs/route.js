import { resolveReadTarget } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { validateDocPath } from '@/lib/docs-path';
import { getActiveOrg, getDefaultRepo, getGitHubAuthToken, github, memberFor } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import DocumentationAudit from '@/models/DocumentationAudit';
import DocumentationDraft from '@/models/DocumentationDraft';

export const runtime = 'nodejs';

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const member = await memberFor(session);

    const activeOrg = await getActiveOrg();
    const params = new URL(request.url).searchParams;
    const { repo, allowed } = await resolveReadTarget(session, activeOrg, (params.get('repo') || '').replace(/[^a-zA-Z0-9_.-]/g, ''));
    const requestedPath = validateDocPath(params.get('path') || 'README.md') || 'README.md';

    const [orgRepos, treeRes, fileRes, drafts, audits, token] = await Promise.all([
      allowed.map(name => ({ name })),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/git/trees/HEAD?recursive=1`).catch(() => ({ tree: [] })),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/contents/${requestedPath}`).catch(() => null),
      DocumentationDraft.find({ organization: activeOrg, repository: repo }).sort({ updatedAt: -1 }).lean(),
      DocumentationAudit.find({ organization: activeOrg, repository: repo }).sort({ createdAt: -1 }).limit(20).lean(),
      getGitHubAuthToken().catch(() => ''),
    ]);

    const treeFiles = (treeRes?.tree || [])
      .filter(item => item.type === 'blob' && (item.path === 'README.md' || /^docs\/.*\.md$/i.test(item.path)))
      .map(item => item.path)
      .sort();

    const liveContent = fileRes?.content ? Buffer.from(fileRes.content, 'base64').toString('utf8') : '';
    const liveSha = fileRes?.sha || '';
    const activeDraft = drafts.find(d => d.filePath === requestedPath) || null;

    return NextResponse.json({
      success: true,
      data: {
        repository: `${activeOrg}/${repo}`,
        repoName: repo,
        availableRepos: orgRepos.map(r => r.name),
        files: treeFiles,
        filePath: requestedPath,
        liveContent,
        liveSha,
        liveUrl: fileRes?.html_url || `https://github.com/${activeOrg}/${repo}/blob/HEAD/${requestedPath}`,
        draft: activeDraft,
        drafts,
        audits,
        role: member.role,
        writeCapable: Boolean(token) && ['ADMIN', 'MAINTAINER'].includes(member.role),
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}

export async function POST(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const member = await memberFor(session);
    if (!['ADMIN', 'MAINTAINER'].includes(member.role)) {
      return NextResponse.json({ success: false, error: 'Maintainer permission required to save drafts.' }, { status: 403 });
    }

    const activeOrg = await getActiveOrg();
    const body = await request.json();
    const repo = String(body.repository || await getDefaultRepo(activeOrg)).replace(/[^a-zA-Z0-9_.-]/g, '');
    const filePath = validateDocPath(body.filePath);
    if (!filePath) {
      return NextResponse.json({ success: false, error: 'Invalid documentation path. Must be README.md or docs/**/*.md.' }, { status: 400 });
    }

    const title = String(body.title || filePath.split('/').pop()).trim().slice(0, 200);
    const content = String(body.content || '').slice(0, 200000);
    const baseSha = String(body.baseSha || '').trim();

    const draft = await DocumentationDraft.findOneAndUpdate(
      { organization: activeOrg, repository: repo, filePath },
      {
        $set: {
          title,
          content,
          baseSha,
          status: body.status && ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'ARCHIVED'].includes(body.status) ? body.status : 'DRAFT',
          ownerUserId: session.userId,
          ownerGithubLogin: member.githubLogin || session.githubLogin || '',
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();

    await DocumentationAudit.create({
      organization: activeOrg,
      repository: repo,
      filePath,
      actorUserId: session.userId,
      actorGithubLogin: member.githubLogin || session.githubLogin || '',
      action: 'draft.save',
      outcome: 'SUCCESS',
      details: { status: draft.status, baseSha },
    });

    return NextResponse.json({ success: true, data: draft });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
