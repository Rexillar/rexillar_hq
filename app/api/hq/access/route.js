import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/require-session';
import dbConnect from '@/lib/mongodb';
import WorkspaceMember from '@/models/WorkspaceMember';
import User from '@/models/User';
import { workspacePolicy } from '@/lib/workspace-policy';
import { readableRepositories } from '@/lib/repository-reads';
import { requireRepositoryWrite } from '@/lib/github-write-access';
import RepositorySync from '@/models/RepositorySync';

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  await dbConnect();
  const member = await WorkspaceMember.findOne({ userId: session.userId }).select('admissionStatus role').lean();
  const access = workspacePolicy(session, member);
  const params = new URL(request.url).searchParams;
  if (params.has('details')) {
    const identity = await User.findById(session.userId).select('githubOrgMembership githubOrgMembershipCheckedAt').lean();
    if (identity?.githubOrgMembershipCheckedAt && Date.now() - new Date(identity.githubOrgMembershipCheckedAt).getTime() < 3600000) {
      access.githubOrgMembership = identity.githubOrgMembership;
    }
  }
  if (access.admitted && params.has('details')) {
    try {
      access.repositories = await readableRepositories(session, 'Rexillar');
      const repo = params.get('repo') || access.repositories[0];
      if (repo && access.repositories.includes(repo)) {
        access.repo = repo;
        access.publish = access.canManage && await requireRepositoryWrite(session, repo, 'publish').then(() => true, () => false);
        const state = await RepositorySync.findById('Rexillar/' + repo.toLowerCase()).lean();
        access.sync = { attempted: state?.attemptedAt, success: state?.succeededAt, failed: state?.failed };
      }
    } catch { access.unavailable = true; }
  }
  return NextResponse.json({ ...access, checked: new Date().toISOString() }, { headers: { 'Cache-Control': 'private, no-store' } });
}
