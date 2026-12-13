export const workspaceRooms = [
  'reviews', 'team-work', 'triage', 'release', 'contributors', 'announcements', 'welcome', 'maintainers',
];

export const workspaceRoomLabels = {
  reviews:'Review chat', 'team-work':'Team work', triage:'Triage room', release:'Release room',
  contributors:'Contributors', announcements:'Announcements', welcome:'Welcome', maintainers:'Maintainers',
};

export function readableWorkspaceRooms(policy) {
  if (policy.canManage) return workspaceRooms;
  return policy.admitted ? workspaceRooms.filter(room => room !== 'maintainers') : ['reviews'];
}

export function workspaceRoomPath(room) {
  return room === 'team-work' ? '/team' : '/hq/room/' + room;
}
