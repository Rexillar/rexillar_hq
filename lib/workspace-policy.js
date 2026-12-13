export function configuredAdministrator(session) {
  const adminEmails = (process.env.REXILLAR_ADMIN_EMAILS || '')
    .split(',')
    .map(v => v.trim().toLowerCase())
    .filter(Boolean);
  const adminLogins = (process.env.REXILLAR_ADMIN_LOGINS || '')
    .split(',')
    .map(v => v.trim().toLowerCase())
    .filter(Boolean);

  return (Boolean(session.email) && adminEmails.includes(String(session.email).toLowerCase())) ||
    (Boolean(session.githubLogin) && adminLogins.includes(String(session.githubLogin).toLowerCase()));
}

export function workspacePolicy(session, member) {
  const revoked = member?.admissionStatus === 'REVOKED';
  const available = !revoked && !session.membershipRestricted;
  const owner = available && configuredAdministrator(session);
  const admitted = available && (owner || member?.admissionStatus === 'ADMITTED');
  const role = owner ? 'ADMIN' : member?.role;
  return {
    admitted, role: admitted ? role : null,
    status: revoked ? 'REVOKED' : session.membershipRestricted ? 'MEMBERSHIP_UNVERIFIED' :
      admitted ? 'ADMITTED' : member?.admissionStatus || 'PUBLIC',
    canManage: admitted && ['ADMIN','MAINTAINER'].includes(role),
    reviewWrite: !revoked && role !== 'VIEWER',
  };
}
