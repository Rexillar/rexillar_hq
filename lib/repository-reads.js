import { verifiedHQ, isLegacyHQ } from './repo-identity';
import User from '@/models/User';
import WorkspaceIntegration from '@/models/WorkspaceIntegration';
import { github, REXILLAR_ORG, hasGitHubAppCredentials, WorkspaceAccessError } from '@/lib/rexillar';

// Share only concurrent discovery requests. Never cache a user's private permissions.
let discovering;
async function publicNames() {
  const names = new Map();
  let renamed = false;
  for (let page = 1; ; page++) {
    const rows = await github('/orgs/' + REXILLAR_ORG + '/repos?type=public&per_page=100&page=' + page, { cache: 'no-store' });
    if (!Array.isArray(rows)) throw new Error('Invalid repository list');
    for (const repo of rows) {
      if (repo.private === false && (!repo.visibility || repo.visibility === 'public') &&
          repo.owner?.login?.toLowerCase() === REXILLAR_ORG.toLowerCase() && validName(repo.name)) {
        names.set(repo.name.toLowerCase(), repo.name);
        if (verifiedHQ(repo)) renamed = true;
      }
    }
    if (rows.length < 100) return { names, renamed: renamed && !names.has('rexillar_app') };
  }
}

const validName = name => typeof name === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(name);

async function repositoryScope(session, organization) {
  if (!session?.userId || organization !== REXILLAR_ORG) return {allowed:[]};
  const integration = await WorkspaceIntegration.findOne({ key: 'rexillar-github', organization }).lean();
  const selected = integration?.selectedRepositories || [];
  discovering ||= publicNames().finally(() => { discovering = null; });
  const catalog = await discovering.catch(() => null);
  const visible = catalog?.names;
  if (!visible && !selected.length) throw new WorkspaceAccessError('GitHub repository visibility could not be verified. Try again shortly.', 503);
  if (!selected.length) return { allowed: [...visible.values()], renamed: catalog.renamed };
  const scope = [...new Set(selected.filter(validName).map(name => isLegacyHQ(name) && catalog?.renamed ? visible.get('rexillar_hq') : name))];
  const allowed = scope.map(name => visible?.get(name.toLowerCase())).filter(Boolean);
  const names = scope.filter(name => !visible?.has(name.toLowerCase()));
  if (!names.length || !hasGitHubAppCredentials()) {
    if (!visible) throw new WorkspaceAccessError('GitHub repository visibility could not be verified. Try again shortly.', 503);
    return { allowed, renamed: catalog?.renamed };
  }
  const user = await User.findById(session.userId).select('primaryGithubId githubLogin').lean();
  if (!user?.primaryGithubId || !user.githubLogin) return { allowed, renamed: catalog?.renamed };
  for (let i = 0; i < names.length; i += 6) {
    const batch = await Promise.all(names.slice(i, i + 6).map(async name => {
      try {
        const r = await github('/repos/' + encodeURIComponent(organization) + '/' + encodeURIComponent(name) +
          '/collaborators/' + encodeURIComponent(user.githubLogin) + '/permission', { requireAuth: true, cache: 'no-store' });
        return String(r.user?.id) === user.primaryGithubId && ['admin','maintain','write','triage','read'].includes(r.permission) ? name : null;
      } catch { return null; }
    }));
    allowed.push(...batch.filter(Boolean));
  }
  return { allowed, renamed: catalog?.renamed };
}

export async function resolveReadTarget(session, organization, requested) {
  const { allowed, renamed } = await repositoryScope(session, organization);
  if (renamed && isLegacyHQ(requested)) requested = 'rexillar_hq';
  const repo = requested ? allowed.find(name => name.toLowerCase() === requested.toLowerCase()) : allowed[0];
  if (!repo) throw new WorkspaceAccessError(requested
    ? 'Repository unavailable. Check the workspace selection and your GitHub permissions.'
    : 'No readable repositories. Ask a maintainer to check the GitHub selection.', 403);
  if (renamed && allowed.includes('rexillar_hq')) renamedScopes.add(allowed);
  return { repo, allowed };
}

export async function readableRepositories(session, organization) {
  const { allowed = [], renamed } = await repositoryScope(session, organization);
  if (renamed && allowed.includes('rexillar_hq')) renamedScopes.add(allowed);
  return allowed;
}

// The alias only applies to project links in this exact verified read scope.
const renamedScopes = new WeakSet();
export function projectNames(names) {
  return renamedScopes.has(names) ? [...names, 'rexillar_app'] : names;
}

export async function requireReadableRepository(session, organization, repo) {
  const allowed = await readableRepositories(session, organization);
  if (!allowed.includes(repo)) throw new WorkspaceAccessError('Repository unavailable. Check the workspace selection and your GitHub permissions.', 403);
  return allowed;
}

export function projectRepositoryFilter(names) {
  return { repositoryNames: { $not: { $elemMatch: { $nin: projectNames(names) } } } };
}
