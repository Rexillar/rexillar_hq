import { readableRepositories } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { getActiveOrg, memberFor, syncRexillarRepositories } from '@/lib/rexillar';
import GitHubRecord from '@/models/GitHubRecord';
import WorkspaceMember from '@/models/WorkspaceMember';

function reasons(record) {
  const labels = (record.labels || []).map(v => v.toLowerCase());
  if (labels.some(v => v.includes('release') || v.includes('blocker'))) return 'Blocks the next release';
  if (!record.assignees?.length && labels.includes('good first issue')) return 'Unassigned and labeled good first issue';
  if (!record.assignees?.length) return 'Unassigned work needs an owner';
  if (labels.some(v => v.includes('bug') || v.includes('urgent'))) return 'Urgent bug needs triage';
  return 'Recently updated open work';
}

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const member = await memberFor(session);

    const activeOrg = await getActiveOrg();
    const existingCount = await GitHubRecord.countDocuments({ org: activeOrg });
    let syncMode = 'cached';
    if (existingCount === 0 && ['ADMIN', 'MAINTAINER'].includes(member.role)) {
      try {
        const result = await syncRexillarRepositories(activeOrg);
        syncMode = result.complete ? 'auto-synced' : 'failed';
      } catch {
        syncMode = 'failed';
      }
    }

    const p = new URL(request.url).searchParams;
    const q = { org: activeOrg, kind: p.get('kind') || { $in: ['issue', 'pull'] }, state: 'open' };
    for (const key of ['repository', 'milestone']) {
      if (p.get(key)) q[key] = p.get(key);
    }
    if (p.get('assignee')) q.assignees = p.get('assignee');
    if (p.get('label')) q.labels = p.get('label');

    const readable = await readableRepositories(session, activeOrg);
    if (q.repository && !readable.includes(q.repository)) return NextResponse.json({ success: false, error: 'Repository access required.' }, { status: 403 });
    q.repository ||= { $in: readable };
    const [records, members] = await Promise.all([
      GitHubRecord.find(q).select('-payload').sort({ updatedAtGitHub: -1 }).lean(),
      WorkspaceMember.find({ admissionStatus: 'ADMITTED' }).select('githubLogin role optedInSkills availability').lean(),
    ]);

    const workloadByLogin = new Map();
    for (const record of records) {
      for (const login of record.assignees || []) {
        workloadByLogin.set(login, (workloadByLogin.get(login) || 0) + 1);
      }
    }

    return NextResponse.json({
      success: true,
      role: member.role,
      currentLogin: member.githubLogin || session.githubLogin || '',
      readableCount: readable.length,
      data: records.map(r => ({
        ...r,
        recommendation: { reason: reasons(r), rank: r.assignees?.length ? 2 : 1 },
      })),
      members: members.map(m => ({
        githubLogin: m.githubLogin,
        role: m.role,
        skills: m.optedInSkills,
        availability: m.availability,
        workload: workloadByLogin.get(m.githubLogin) || 0,
      })),
      sync: syncMode,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
