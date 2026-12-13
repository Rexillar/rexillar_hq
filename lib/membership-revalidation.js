import dbConnect from '@/lib/mongodb';
import { inspectGitHubMembership } from '@/lib/github-membership';
import { hasGitHubAppCredentials } from '@/lib/rexillar';
import User from '@/models/User';

export const membershipMaxAge = 60 * 60 * 1000;
const retryDelay = 60 * 1000;
const checks = new Map();

export function membershipAccessRestricted(account, now = Date.now()) {
  if (!account?.githubOrgActiveAt) return false;
  return ['OUTSIDE', 'INVITED'].includes(account.githubOrgMembership) ||
    now - new Date(account.githubOrgActiveAt).getTime() >= membershipMaxAge;
}

async function refresh(account, now) {
  const state = await inspectGitHubMembership({ id:account.primaryGithubId, login:account.githubLogin }) ?? 'UNKNOWN';
  const verified = {
    githubOrgMembership:state,
    githubOrgMembershipCheckedAt:new Date(now),
    ...(state === 'ACTIVE' ? { githubOrgActiveAt:new Date(now) } : {}),
  };
  const identity = { _id:account._id, primaryGithubId:account.primaryGithubId, githubLogin:account.githubLogin };
  const updated = await User.updateOne({
    ...identity, githubOrgMembershipCheckedAt:account.githubOrgMembershipCheckedAt ?? null,
  }, { $set:verified });
  if (updated.matchedCount) return { ...account, ...verified };
  return User.findById(account._id).select('githubOrgMembership githubOrgActiveAt').lean();
}

export async function refreshSessionMembership(session) {
  // A missing provider must never extend an existing lease. A previously unverified
  // account keeps its existing HQ admission rules.
  await dbConnect();
  const account = await User.findById(session.userId)
    .select('primaryGithubId githubLogin githubOrgMembership githubOrgMembershipCheckedAt githubOrgActiveAt').lean();
  if (!account?.primaryGithubId || !account.githubLogin || !hasGitHubAppCredentials()) {
    return membershipAccessRestricted(account);
  }
  const now = Date.now();
  const checkedAt = account.githubOrgMembershipCheckedAt ? new Date(account.githubOrgMembershipCheckedAt).getTime() : 0;
  const retrySoon = account.githubOrgMembership === 'UNKNOWN' || membershipAccessRestricted(account, now);
  if (now - checkedAt < (retrySoon ? retryDelay : membershipMaxAge)) return membershipAccessRestricted(account, now);

  let check = checks.get(session.userId);
  if (!check) {
    check = refresh(account, now).finally(() => checks.delete(session.userId));
    checks.set(session.userId, check);
  }
  const result = await check;
  return !result || membershipAccessRestricted(result);
}
