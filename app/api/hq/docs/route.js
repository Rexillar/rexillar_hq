import { requireRepositoryWrite } from '@/lib/github-write-access';
import { markdownPath, markdownFiles, firstDocument } from '@/lib/documentation';
import { resolveReadTarget } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { validateDocPath } from '@/lib/docs-path';
import { getActiveOrg, getDefaultRepo, github, memberFor } from '@/lib/rexillar';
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
    const { repo, allowed } = await resolveReadTarget(session, activeOrg, params.get('repo') || '');
    const requestedPath = params.get('path') || '';
    if (requestedPath && !markdownPath(requestedPath)) {
      return NextResponse.json({ success: false, error: 'Invalid Markdown path.' }, { status: 400 });
    }
    const base = '/repos/' + encodeURIComponent(activeOrg) + '/' + encodeURIComponent(repo);
    const readFile = path => github(base + '/contents/' + path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' });
    const decode = file => {
      if (file?.type !== 'file' || file.encoding !== 'base64' || file.size > 200000) {
        throw new Error('This file is unavailable or exceeds the 200 KB preview limit.');
      }
      return Buffer.from(file.content, 'base64').toString('utf8');
    };

    // Search only fetches the requested source after checking this user's repository access.
    if (params.get('contentOnly') === '1' && requestedPath) {
      const text = decode(await readFile(requestedPath));
      return NextResponse.json({ success: true, data: { text } }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const canEdit = ['ADMIN', 'MAINTAINER'].includes(member.role);
    const scope = { organization: activeOrg, repository: repo };
    const [tree, audits, writeCapable] = await Promise.all([
      github(base + '/git/trees/HEAD?recursive=1').catch(() => null),
      canEdit ? DocumentationAudit.find(scope).sort({ createdAt: -1 }).limit(20).lean() : [],
      canEdit && requireRepositoryWrite(session, repo, 'publish').then(() => true, () => false),
    ]);
    const files = markdownFiles(tree?.tree || []);
    const filePath = requestedPath || firstDocument(files) || (!tree || tree.truncated ? 'README.md' : '');
    const draft = canEdit && filePath ? await DocumentationDraft.findOne({ ...scope, filePath }).lean() : null;
    let liveContent = '', liveSha = '', fileError = '';
    if (filePath) {
      try {
        const file = await readFile(filePath);
        liveContent = decode(file);
        liveSha = file.sha;
      } catch {
        fileError = 'Cannot preview this file. It may have moved, exceed 200 KB or be temporarily unavailable.';
      }
    }
    return NextResponse.json({
      success: true,
      data: {
        repository: activeOrg + '/' + repo, repoName: repo, availableRepos: allowed,
        files, filePath, liveContent, liveSha, fileError, incomplete: !tree || Boolean(tree.truncated),
        liveUrl: 'https://github.com/' + activeOrg + '/' + repo + '/blob/HEAD/' + filePath.split('/').map(encodeURIComponent).join('/'),
        draft, audits, role: member.role, writeCapable,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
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
    const { repo } = await resolveReadTarget(session, activeOrg, String(body.repository || await getDefaultRepo(activeOrg)));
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
