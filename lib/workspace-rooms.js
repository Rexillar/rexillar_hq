export const workspaceRooms = [
  'reviews', 'team-work', 'triage', 'release', 'contributors', 'announcements', 'welcome', 'maintainers',
];

export function readableWorkspaceRooms(policy) {
  if (policy.canManage) return workspaceRooms;
  return policy.admitted ? workspaceRooms.filter(room => room !== 'maintainers') : ['reviews'];
}

export function workspaceRoomPath(room) {
  return room === 'team-work' ? '/team' : '/hq/room/' + room;
}
