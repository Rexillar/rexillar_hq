import { isLegacyHQ, verifiedHQ } from './repo-identity';
import User from '@/models/User';
import WorkspaceIntegration from '@/models/WorkspaceIntegration';
import { github, hasGitHubAppCredentials, memberFor, REXILLAR_ORG, WorkspaceAccessError } from '@/lib/rexillar';

export async function requireRepositoryWrite(session, repository, action) {
  const member = await memberFor(session);
  const roles = action === 'assign' ? ['ADMIN', 'MAINTAINER', 'MENTOR'] : ['ADMIN', 'MAINTAINER'];
  if (!roles.includes(member.role)) throw new WorkspaceAccessError('Issue management permission required.');
  if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(repository || '')) throw new WorkspaceAccessError('Invalid repository.', 400);
  const integration = await WorkspaceIntegration.findOne({ key: 'rexillar-github' }).lean();
  let selected = (integration?.selectedRepositories || []).some(name => name.toLowerCase() === repository.toLowerCase());
  if (!selected && repository === 'rexillar_hq' && integration?.selectedRepositories?.some(isLegacyHQ) && hasGitHubAppCredentials()) {
    const metadata = await github('/repos/Rexillar/rexillar_hq', { requireAuth:true, redirect:'error', cache:'no-store' });
    selected = verifiedHQ(metadata);
  }
  if (!hasGitHubAppCredentials() || integration?.organization?.toLowerCase() !== REXILLAR_ORG.toLowerCase() ||
      !selected) {
    throw new WorkspaceAccessError('This repository requires an explicitly connected GitHub App installation.');
  }
  const user = await User.findById(session.userId).select('primaryGithubId githubLogin').lean();
  if (!user?.githubLogin || !user.primaryGithubId) throw new WorkspaceAccessError('Verified GitHub identity required.');
  const permission = await github('/repos/' + REXILLAR_ORG + '/' + encodeURIComponent(repository) +
    '/collaborators/' + encodeURIComponent(user.githubLogin) + '/permission', { requireAuth: true });
  if (String(permission.user?.id) !== user.primaryGithubId || !['admin', 'write', 'maintain'].includes(permission.permission)) {
    throw new WorkspaceAccessError('GitHub repository write permission required.');
  }
}
