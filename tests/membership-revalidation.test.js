import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { membershipMaxAge, refreshSessionMembership } from '@/lib/membership-revalidation';
import { inspectGitHubMembership } from '@/lib/github-membership';
import { hasGitHubAppCredentials } from '@/lib/rexillar';
import { workspacePolicy } from '@/lib/workspace-policy';
import User from '@/models/User';

vi.mock('@/lib/mongodb', () => ({default:vi.fn()}));
vi.mock('@/lib/github-membership', () => ({inspectGitHubMembership:vi.fn()}));
vi.mock('@/lib/rexillar', () => ({hasGitHubAppCredentials:vi.fn()}));
vi.mock('@/models/User', () => ({default:{findById:vi.fn(),updateOne:vi.fn()}}));

const session = {userId:'account-A',githubLogin:'alpha'};
const teamMember = {admissionStatus:'ADMITTED',role:'VIEWER'};
const start = Date.parse('2026-12-13T10:00:00Z');
const approvedAccount = {
  _id:'account-A', primaryGithubId:'42', githubLogin:'alpha',
  githubOrgMembership:'ACTIVE', githubOrgActiveAt:new Date(start), githubOrgMembershipCheckedAt:new Date(start),
};

function records(...rows) {
  for (const row of rows) User.findById.mockReturnValueOnce({select:()=>({lean:async()=>row})});
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  hasGitHubAppCredentials.mockReturnValue(true);
  User.updateOne.mockResolvedValue({matchedCount:1});
});
afterEach(() => vi.useRealTimers());

it('rechecks at one hour across sessions, blocks during an outage and restores the existing role on recovery', async () => {
  vi.setSystemTime(start + membershipMaxAge - 1);
  records(approvedAccount);
  expect(await refreshSessionMembership(session)).toBe(false);
  expect(inspectGitHubMembership).not.toHaveBeenCalled();
  vi.setSystemTime(start + membershipMaxAge);
  records(approvedAccount, approvedAccount);
  inspectGitHubMembership.mockResolvedValueOnce('UNKNOWN');
  const result = await Promise.all([refreshSessionMembership(session), refreshSessionMembership({...session})]);
  expect(result).toEqual([true,true]);
  expect(inspectGitHubMembership).toHaveBeenCalledTimes(1);
  expect(workspacePolicy({...session,membershipRestricted:true},teamMember)).toMatchObject({
    admitted:false, status:'MEMBERSHIP_UNVERIFIED', canManage:false,
  });

  vi.setSystemTime(start + membershipMaxAge + 60000);
  records({...approvedAccount,githubOrgMembership:'UNKNOWN',githubOrgMembershipCheckedAt:new Date(start + membershipMaxAge)});
  inspectGitHubMembership.mockResolvedValueOnce('ACTIVE');
  expect(await refreshSessionMembership(session)).toBe(false);
  expect(workspacePolicy(session,teamMember).role).toBe('VIEWER');
  expect(workspacePolicy(session,{...teamMember,admissionStatus:'REVOKED'}).status).toBe('REVOKED');
});

it('does not remove manual admission for an account that was never verified as an organization member', async () => {
  vi.setSystemTime(start + membershipMaxAge);
  records({_id:'account-B',primaryGithubId:'77',githubLogin:'bravo'});
  inspectGitHubMembership.mockResolvedValueOnce('OUTSIDE');
  expect(await refreshSessionMembership({userId:'account-B',githubLogin:'bravo'})).toBe(false);
  expect(inspectGitHubMembership).toHaveBeenCalledWith({id:'77',login:'bravo'});
});
