import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { getActiveOrg, github, memberFor } from '@/lib/rexillar';
import { resolveReadTarget } from '@/lib/repository-reads';

export const runtime = 'nodejs';

function decodeContent(fileResponse) {
  if (!fileResponse || typeof fileResponse.content !== 'string') return '';
  return Buffer.from(fileResponse.content, 'base64').toString('utf8');
}

function encodeRepoPath(filePath) {
  return filePath
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    await memberFor(session);

    const activeOrg = await getActiveOrg();
    const params = new URL(request.url).searchParams;
    const rawRepo = (params.get('repo') || '').split('/').pop() || '';
    const { repo } = await resolveReadTarget(
      session,
      activeOrg,
      rawRepo.replace(/[^a-zA-Z0-9_.-]/g, ''),
    );

    const prNumber = Number(params.get('pr'));
    if (!Number.isInteger(prNumber) || prNumber <= 0) {
      return NextResponse.json({ success: false, error: 'Valid pr number is required.' }, { status: 400 });
    }

    const [pr, files] = await Promise.all([
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/pulls/${prNumber}`),
      github(`/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/pulls/${prNumber}/files?per_page=100`),
    ]);

    const baseCommit = pr?.base?.sha || '';
    const latestCommit = pr?.head?.sha || '';
    const changedFiles = (Array.isArray(files) ? files : []).map(f => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
    }));

    const requestedPath = (params.get('path') || '').replace(/^\/+/, '');
    const docCandidate =
      requestedPath ||
      changedFiles.find(f => /\.(md|mdx|txt)$/i.test(f.filename))?.filename ||
      changedFiles[0]?.filename ||
      '';

    let previousText = '';
    let candidateText = '';

    if (docCandidate && baseCommit && latestCommit) {
      const encoded = encodeRepoPath(docCandidate);
      const [baseRes, headRes] = await Promise.all([
        github(
          `/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/contents/${encoded}?ref=${encodeURIComponent(baseCommit)}`,
        ).catch(() => null),
        github(
          `/repos/${encodeURIComponent(activeOrg)}/${encodeURIComponent(repo)}/contents/${encoded}?ref=${encodeURIComponent(latestCommit)}`,
        ).catch(() => null),
      ]);
      previousText = decodeContent(baseRes);
      candidateText = decodeContent(headRes);
    }

    return NextResponse.json({
      success: true,
      data: {
        repository: `${activeOrg}/${repo}`,
        prNumber,
        prTitle: pr?.title || '',
        baseCommit,
        latestCommit,
        changedFiles,
        policyDocPath: docCandidate,
        previousText,
        candidateText,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Unable to load PR policy files from GitHub.' },
      { status: 500 },
    );
  }
}
