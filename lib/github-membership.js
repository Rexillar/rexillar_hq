import { getGitHubAuthToken, hasGitHubAppCredentials, REXILLAR_ORG } from '@/lib/rexillar';

export async function inspectGitHubMembership(profile) {
  if (!hasGitHubAppCredentials()) return null;
  const signal = AbortSignal.timeout(2500);
  try {
    const token = await Promise.race([
      getGitHubAuthToken(),
      new Promise(resolve => signal.addEventListener('abort', () => resolve(null), { once:true })),
    ]);
    if (!token || signal.aborted) return 'UNKNOWN';
    const options = {
      signal, redirect:'error', cache:'no-store',
      headers:{
        Accept:'application/vnd.github+json',
        Authorization:'Bearer ' + token,
        'X-GitHub-Api-Version':'2022-11-28',
      },
    };
    const response = await fetch(
      'https://api.github.com/orgs/' + REXILLAR_ORG + '/memberships/' + encodeURIComponent(profile.login),
      options,
    );
    if (response.status === 404) {
      // Public member listings can succeed without organization permissions.
      const membershipAccess = await fetch('https://api.github.com/orgs/' + REXILLAR_ORG + '/invitations?per_page=1', options);
      await membershipAccess.body?.cancel();
      return membershipAccess.ok ? 'OUTSIDE' : 'UNKNOWN';
    }
    if (!response.ok) return 'UNKNOWN';
    const data = await response.json();
    if (String(data.user?.id) !== profile.id || data.organization?.login?.toLowerCase() !== REXILLAR_ORG.toLowerCase()) {
      return 'UNKNOWN';
    }
    if (data.state === 'active') return 'ACTIVE';
    if (data.state === 'pending') return 'INVITED';
    return 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}
