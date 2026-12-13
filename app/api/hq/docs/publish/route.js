import { requireRepositoryWrite } from '@/lib/github-write-access';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { validateDocPath } from '@/lib/docs-path';
import { github, requireMaintainer, REXILLAR_ORG } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import DocumentationAudit from '@/models/DocumentationAudit';
import DocumentationDraft from '@/models/DocumentationDraft';

export const runtime = 'nodejs';

export async function POST(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const member = await requireMaintainer(session);

    const body = await request.json();
    const repo = String(body.repository || '').replace(/[^a-zA-Z0-9_.-]/g, '');
    await requireRepositoryWrite(session, repo, 'publish');
    const filePath = validateDocPath(body.filePath);
    if (!filePath) {
      return NextResponse.json({ success: false, error: 'Invalid documentation path.' }, { status: 400 });
    }

    const content = String(body.content || '');
    const baseSha = String(body.baseSha || '').trim();
    const prTitle = String(body.prTitle || `docs: update ${filePath}`).trim().slice(0, 200);

    // 1. Verify current GitHub file SHA to prevent silent overwrites
    const existingFile = await github(`/repos/${REXILLAR_ORG}/${repo}/contents/${filePath}`).catch(() => null);
    if (existingFile?.sha && baseSha && existingFile.sha !== baseSha) {
      await DocumentationAudit.create({
        organization: REXILLAR_ORG,
        repository: repo,
        filePath,
        actorUserId: session.userId,
        actorGithubLogin: member.githubLogin || '',
        action: 'pr.publish',
        outcome: 'CONFLICT',
        details: { expectedSha: baseSha, actualSha: existingFile.sha },
      });
      return NextResponse.json(
        { success: false, error: 'Conflict: the file on GitHub was updated since your draft started. Reload latest before publishing.' },
        { status: 409 },
      );
    }

    // 2. Get default branch & HEAD SHA
    const repoMeta = await github(`/repos/${REXILLAR_ORG}/${repo}`);
    const defaultBranch = repoMeta.default_branch || 'main';
    const refData = await github(`/repos/${REXILLAR_ORG}/${repo}/git/ref/heads/${encodeURIComponent(defaultBranch)}`);
    const headSha = refData?.object?.sha;
    if (!headSha) throw new Error('Could not resolve default branch HEAD SHA.');

    // 3. Create documentation branch
    const slug = filePath.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().slice(0, 32);
    const branchName = `docs/${slug}-${Date.now().toString(36)}`;
    await github(`/repos/${REXILLAR_ORG}/${repo}/git/refs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha: headSha }),
    });

    // 4. Commit updated Markdown file onto branch
    await github(`/repos/${REXILLAR_ORG}/${repo}/contents/${filePath}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: prTitle,
        content: Buffer.from(content, 'utf8').toString('base64'),
        branch: branchName,
        ...(existingFile?.sha ? { sha: existingFile.sha } : {}),
      }),
    });

    // 5. Open Pull Request
    const pr = await github(`/repos/${REXILLAR_ORG}/${repo}/pulls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: prTitle,
        head: branchName,
        base: defaultBranch,
        body: `Published from **Rexillar HQ Documentation Station** by @${member.githubLogin || 'maintainer'}.\n\n- Target file: \`${filePath}\``,
      }),
    });

    // 6. Persist draft PR metadata & audit record
    const draft = await DocumentationDraft.findOneAndUpdate(
      { organization: REXILLAR_ORG, repository: repo, filePath },
      {
        $set: {
          content,
          baseSha: existingFile?.sha || '',
          status: 'IN_REVIEW',
          branchName,
          prNumber: pr.number,
          prUrl: pr.html_url,
          ownerUserId: session.userId,
          ownerGithubLogin: member.githubLogin || '',
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();

    await DocumentationAudit.create({
      organization: REXILLAR_ORG,
      repository: repo,
      filePath,
      actorUserId: session.userId,
      actorGithubLogin: member.githubLogin || '',
      action: 'pr.publish',
      outcome: 'SUCCESS',
      details: { branchName, prNumber: pr.number, prUrl: pr.html_url },
    });

    return NextResponse.json({ success: true, data: { draft, prUrl: pr.html_url, prNumber: pr.number, branchName } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 502 });
  }
}
