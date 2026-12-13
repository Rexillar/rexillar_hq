// Both GitHub names resolved to this ID on 2026-12-13. Never infer a rename by spelling alone.
export const isLegacyHQ = name => name?.toLowerCase() === 'rexillar_app';
export function verifiedHQ(repo) {
  return String(repo?.id) === '1491127230' && repo.owner?.login?.toLowerCase() === 'rexillar' &&
    repo.name?.toLowerCase() === 'rexillar_hq';
}

export function canonicalName(name, repos) {
  if (!isLegacyHQ(name)) return name;
  const match = repos.find(verifiedHQ);
  if (!match || repos.some(r => isLegacyHQ(r.name))) throw new Error('Check the renamed repository in Settings before syncing.');
  return match.name;
}
