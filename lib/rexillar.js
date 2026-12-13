import { configuredAdministrator } from './workspace-policy';
import RepositorySync from '@/models/RepositorySync';
import { canonicalName, isLegacyHQ } from '@/lib/repo-identity';
import { publicAuth } from '@/lib/github-public';
import crypto from 'crypto';
import { createAppAuth } from '@octokit/auth-app';
import GitHubRecord from '@/models/GitHubRecord';
import WorkspaceIntegration from '@/models/WorkspaceIntegration';
import WorkspaceMember from '@/models/WorkspaceMember';

export const REXILLAR_ORG = 'Rexillar';
const SYNC_CONCURRENCY = 8;
const REPO_CACHE_TTL_MS = 60_000;
const orgReposCache = new Map();
const orgReposInflight = new Map();

export class WorkspaceAccessError extends Error {
  constructor(message, status = 403) {
    super(message);
    this.name = 'WorkspaceAccessError';
    this.status = status;
  }
}

let cachedAppToken = { token: '', expiresAtMs: 0 };

export function hasGitHubAppCredentials() {
  return Boolean(
    process.env.REXILLAR_GITHUB_APP_ID &&
    process.env.REXILLAR_GITHUB_APP_PRIVATE_KEY &&
    process.env.REXILLAR_GITHUB_INSTALLATION_ID,
  );
}

export function githubToken() {
  return process.env.REXILLAR_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '';
}

export async function getGitHubAuthToken() {
  if (hasGitHubAppCredentials()) {
    const now = Date.now();
    if (cachedAppToken.token && cachedAppToken.expiresAtMs - 300_000 > now) {
      return cachedAppToken.token;
    }
    const privateKey = process.env.REXILLAR_GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, '\n');
    const auth = createAppAuth({
      appId: process.env.REXILLAR_GITHUB_APP_ID,
      privateKey,
      installationId: Number(process.env.REXILLAR_GITHUB_INSTALLATION_ID),
    });
    const result = await auth({ type: 'installation' });
    cachedAppToken = {
      token: result.token,
      expiresAtMs: result.expiresAt ? new Date(result.expiresAt).getTime() : now + 50 * 60_000,
    };
    return cachedAppToken.token;
  }
  return githubToken();
}

export function invalidateCachedGitHubToken() {
  cachedAppToken = { token: '', expiresAtMs: 0 };
}

export { configuredAdministrator };

export async function resolveMembership(session) {
  if (!session?.userId) {
    throw new WorkspaceAccessError('Authentication required.', 401);
  }
  const isAdmin = configuredAdministrator(session);
  const existing = await WorkspaceMember.findOne({ userId: session.userId });
  if (existing?.admissionStatus === 'REVOKED') return existing;
  if (isAdmin) {
    return WorkspaceMember.findOneAndUpdate(
      { userId: session.userId, admissionStatus: { $ne: 'REVOKED' } },
      {
        $set: {
          role: 'ADMIN',
          admissionStatus: 'ADMITTED',
          ...(session.githubLogin ? { githubLogin: session.githubLogin } : {}),
        },
        $setOnInsert: { admittedAt: new Date() },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
  }


  if (existing) {
    let dirty = false;
    if (session.githubLogin && existing.githubLogin !== session.githubLogin.toLowerCase()) {
      existing.githubLogin = session.githubLogin.toLowerCase();
      dirty = true;
    }
    if (dirty && typeof existing.save === 'function') {
      await existing.save();
    }
    return existing;
  }

  return WorkspaceMember.create({
    userId: session.userId,
    role: 'CONTRIBUTOR',
    admissionStatus: 'PENDING',
    githubLogin: session.githubLogin || '',
  });
}

export async function memberFor(session) {
  const member = await resolveMembership(session);
  if (session.membershipRestricted && member.admissionStatus !== 'REVOKED') {
    throw new WorkspaceAccessError('GitHub organization membership needs to be verified before opening private work.', 403);
  }
  // Explicit admission required; legacy records without admissionStatus must be admitted by an admin or via REXILLAR_ADMIN_EMAILS
  if (member.admissionStatus !== 'ADMITTED') {
    const reason = member.admissionStatus === 'REVOKED'
      ? 'Workspace access has been revoked by an administrator.'
      : 'You can explore Rexillar\'s public repositories and use your personal workspace. Access to this organization\'s restricted resources requires approval.';
    throw new WorkspaceAccessError(reason, 403);
  }
  return member;
}

export async function requireMaintainer(session) {
  const member = await memberFor(session);
  if (!['ADMIN', 'MAINTAINER'].includes(member.role)) {
    throw new WorkspaceAccessError('Maintainer permission required.', 403);
  }
  return member;
}

export async function github(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const needsAuth = options.requireAuth || method !== 'GET';
  const token = await getGitHubAuthToken();

  if (needsAuth && !token) {
    throw new Error(
      'GitHub App credentials or REXILLAR_GITHUB_TOKEN required for external writes.',
    );
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Rexillar-HQ',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : publicAuth()),
    ...(options.headers || {}),
  };

  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    signal: options.signal || AbortSignal.timeout(15000),
    headers,
  });

  if (response.status === 401 && hasGitHubAppCredentials()) {
    invalidateCachedGitHubToken();
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const retryAfter = response.headers.get('retry-after');
    if (response.status === 403 && remaining === '0') {
      throw new Error('GitHub API rate limit exceeded. Try again after rate-limit reset.');
    }
    if (response.status === 429 && retryAfter) {
      throw new Error(`GitHub API throttled. Retry after ${retryAfter}s.`);
    }
    throw new Error(data.message || `GitHub request failed (${response.status})`);
  }
  return data;
}

export async function getActiveOrg() {
  return REXILLAR_ORG;
}

export async function getDefaultRepo(orgName) {
  const integration = await WorkspaceIntegration.findOne({ key: 'rexillar-github' }).select('selectedRepositories organization').lean().catch(() => null);
  if (integration?.organization === orgName && integration?.selectedRepositories?.length) {
    const name = integration.selectedRepositories[0];
    return isLegacyHQ(name) ? canonicalName(name, await fetchOrgRepos(orgName)) : name;
  }
  const repos = await fetchOrgRepos(orgName).catch(() => []);
  return repos[0]?.name || '';
}

export async function fetchOrgRepos(orgOverride, { forceRefresh = false } = {}) {
  const orgName = REXILLAR_ORG;
  const cacheKey = orgName.toLowerCase();
  const cached = orgReposCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.repos;
  }
  if (!forceRefresh && orgReposInflight.has(cacheKey)) {
    return orgReposInflight.get(cacheKey);
  }

  const promise = (async () => {
    const token = await getGitHubAuthToken();
    const type = token ? 'all' : 'public';
    const rows = await readPages('/orgs/' + encodeURIComponent(orgName) + '/repos?type=' + type + '&sort=full_name');
    const list = rows.filter(repo => repo.owner?.login?.toLowerCase() === orgName.toLowerCase());
    orgReposCache.set(cacheKey, { repos: list, expiresAt: Date.now() + REPO_CACHE_TTL_MS });
    return list;
  })();

  orgReposInflight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    orgReposInflight.delete(cacheKey);
  }
}

export async function readPages(url, fetchPage = github) {
  const rows = [];
  const seen = new Set();
  for (let page = 1; ; page++) {
    const batch = await fetchPage(url + '&per_page=100&page=' + page, { cache: 'no-store', redirect: 'error' });
    if (!Array.isArray(batch)) throw new Error('Incomplete GitHub list');
    for (const item of batch) {
      if (!item?.id || seen.has(item.id)) throw new Error('GitHub results changed during sync. Refresh again.');
      seen.add(item.id);
      rows.push(item);
    }
    if (batch.length < 100) return rows;
  }
}

export async function syncSingleRepository(orgName, repoName, fetchPage = github, records = GitHubRecord) {
  // Stage both complete snapshots before writing anything, including closures.
  const base = '/repos/' + encodeURIComponent(orgName) + '/' + encodeURIComponent(repoName);
  const [issues, pulls] = await Promise.all([
    readPages(base + '/issues?state=open&sort=created&direction=asc', fetchPage),
    readPages(base + '/pulls?state=open&sort=created&direction=asc', fetchPage),
  ]);
  const pureIssues = (Array.isArray(issues) ? issues : []).filter(item => !item.pull_request);
  const openPulls = Array.isArray(pulls) ? pulls : [];
  const openIssueIds = pureIssues.map(i => i.id);
  const openPullIds = openPulls.map(p => p.id);

  const ops = [
    ...pureIssues.map(issue => ({
      updateOne: {
        filter: { org: orgName, kind: 'issue', repository: repoName, githubId: issue.id },
        update: {
          $set: {
            number: issue.number,
            title: issue.title,
            url: issue.html_url,
            state: issue.state,
            labels: (issue.labels || []).map(l => l.name),
            assignees: (issue.assignees || []).map(a => a.login),
            milestone: issue.milestone?.title || '',
            updatedAtGitHub: issue.updated_at,
            payload: issue,
          },
        },
        upsert: true,
      },
    })),
    ...openPulls.map(pull => ({
      updateOne: {
        filter: { org: orgName, kind: 'pull', repository: repoName, githubId: pull.id },
        update: {
          $set: {
            number: pull.number,
            title: pull.title,
            url: pull.html_url,
            state: pull.state,
            labels: (pull.labels || []).map(l => l.name),
            assignees: (pull.assignees || []).map(a => a.login),
            requestedReviewers: (pull.requested_reviewers || []).map(a => a.login),
            updatedAtGitHub: pull.updated_at,
            payload: pull,
          },
        },
        upsert: true,
      },
    })),
    {
      updateMany: {
        filter: { org: orgName, kind: 'issue', repository: repoName, state: 'open', githubId: { $nin: openIssueIds } },
        update: { $set: { state: 'closed' } },
      },
    },
    {
      updateMany: {
        filter: { org: orgName, kind: 'pull', repository: repoName, state: 'open', githubId: { $nin: openPullIds } },
        update: { $set: { state: 'closed' } },
      },
    },
  ];

  if (ops.length) {
    await records.bulkWrite(ops, { ordered: true });
  }

  return {
    repository: repoName,
    records: pureIssues.length + openPulls.length,
  };
}

async function syncWithLease(org, name) {
  const _id = org + '/' + name.toLowerCase();
  const lease = crypto.randomUUID();
  const now = new Date();
  try {
    await RepositorySync.findOneAndUpdate(
      { _id, $or: [{ expires: { $lte: now } }, { expires: null }] },
      { $set: { lease, expires: new Date(+now + 300000), attemptedAt: now } },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (error.code === 11000) throw new Error('A refresh is already running.');
    throw error;
  }
  let success = false;
  try {
    const result = await syncSingleRepository(org, name);
    success = true;
    return result;
  } finally {
    await RepositorySync.updateOne({ _id, lease }, {
      $unset: { lease: 1, expires: 1 },
      $set: success ? { succeededAt: new Date(), failed: false } : { failed: true },
    });
  }
}

export async function syncRexillarRepositories(orgOverride, onlyRepo) {
  const startedAt = Date.now();
  const integration = await WorkspaceIntegration.findOne({ key: 'rexillar-github' }).lean();
  const orgName = REXILLAR_ORG;
  if (orgOverride && orgOverride !== orgName) throw new Error('Only Rexillar is supported.');
  if (integration?.organization && integration.organization !== orgName) throw new Error('Select Rexillar repositories before syncing.');
  const selected = integration?.selectedRepositories || [];
  const catalog = !selected.length || selected.some(isLegacyHQ)
    ? await fetchOrgRepos(orgName, { forceRefresh: true }) : [];
  const names = selected.length
    ? [...new Set(selected.map(name => canonicalName(name, catalog)))]
    : catalog.filter(repo => repo.private === false).map(repo => repo.name);
  const repos = names.filter(name => !onlyRepo || name === onlyRepo);
  const syncedRepos = [];
  const failedRepos = [];
  let saved = 0;
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(SYNC_CONCURRENCY, repos.length) }, async () => {
    while (cursor < repos.length) {
      const name = repos[cursor++];
      try {
        const result = await syncWithLease(orgName, name);
        syncedRepos.push(name);
        saved += result.records;
      } catch (err) {
        failedRepos.push({ repository: name, error: err?.message || 'Sync failed' });
      }
    }
  }));
  const syncedAt = new Date();
  if (!onlyRepo) {
    await WorkspaceIntegration.findOneAndUpdate(
      { key: 'rexillar-github' },
      { $set: { organization: orgName, lastAttemptedAt: syncedAt,
        ...(!failedRepos.length && syncedRepos.length ? { lastSyncedAt: syncedAt } : {}),
        lastSyncError: failedRepos[0]?.error || '' } },
      { upsert: true },
    );
  }
  return {
    organization: orgName, repositories: syncedRepos, failedRepositories: failedRepos,
    complete: failedRepos.length === 0, records: saved, durationMs: Date.now() - startedAt,
    syncedAt: syncedAt.toISOString(),
  };
}

export function webhookValid(raw, signature) {
  const secret = process.env.REXILLAR_GITHUB_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
  const expectedBuf = Buffer.from(expected);
  const sigBuf = Buffer.from(signature);
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}
