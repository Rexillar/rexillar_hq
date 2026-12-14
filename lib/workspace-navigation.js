// The same destinations drive module links, contextual tabs and the command palette.
const tab = (label, href, context = false) => ({ label, href, context });
const explore = (label, section) => tab(label, '/explore/' + section, true);
const moduleLinks = (label, ...tabs) => ({ label, tabs });

export function workspaceNavigation({ pathname, view, repo, admitted, canManage, publicView }) {
  const project = pathname.match(/^\/hq\/projects\/([^/]+)/)?.[1];
  const projectRoot = project && '/hq/projects/' + project;
  const modules = [
    moduleLinks('Home', tab('Today', '/hq/home'), tab('Inbox', '/hq/home?view=inbox'), ...(admitted ? [tab('Overview', '/hq')] : [])),
    moduleLinks('My Work', ...(admitted ? [tab('Assigned', '/rexillar?view=mywork', true)] : []), tab('Personal', '/personal'),
      ...(admitted ? [tab('Team today', '/rexillar?view=team')] : [tab('Find work', '/rexillar?view=issues', true)])),
    moduleLinks('Projects', tab('Projects', '/hq/projects', true),
      ...(projectRoot && admitted ? [tab('Overview', projectRoot), tab('Board', projectRoot + '/board')] : []),
      ...(admitted ? [tab('Issues & PRs', '/rexillar?view=issues', true)] : []),
      ...(admitted ? [tab('Triage', '/hq/triage'), tab('Release', '/hq/release'), tab('Delivery', '/hq/delivery')] : [])),
    moduleLinks('Code', tab('Repositories', '/rexillar', true),
      ...(admitted ? [tab('Git history', '/hq/git', true), tab('Architecture', '/hq/architecture', true)] : []),
      ...(publicView || !admitted ? [
        explore(admitted ? 'Public Git' : 'Git history', 'git'), explore('Branches', 'branches'), explore(admitted ? 'Public files' : 'Architecture', 'architecture'),
        explore('Issues', 'issues'), explore('Pull requests', 'pulls'), explore('Releases', 'releases'),
      ] : [])),
    moduleLinks('Documentation',
      tab('RecallGate', '/recallgate'),
      publicView || !admitted ? explore('Repository docs', 'docs') : tab('Repository docs', '/hq/docs', true),
      ...(admitted ? [tab('Team docs', '/hq/knowledge', true), tab('Decisions', '/hq/decisions', true)] : [])),
    moduleLinks('Intelligence',
      tab('Sentinel', '/sentinel'),
      ...(admitted ? [tab('Planner', '/hq/planner', true), tab('Change impact', '/hq/impact', true)]
      : [tab('Change impact', '/hq/impact', true)])),
    moduleLinks('Community', tab('Review chat', '/hq/room/reviews'), ...(admitted ? [
      tab('Announcements', '/hq/room/announcements'), tab('Welcome', '/hq/room/welcome'),
      tab('Members', '/hq/members', true), tab('Team work', '/team'), tab('Contributors', '/hq/room/contributors'),
      tab('Triage room', '/hq/room/triage'), tab('Release room', '/hq/room/release'),
      ...(canManage ? [tab('Maintainers', '/hq/room/maintainers')] : []),
    ] : []), ...(publicView || !admitted ? [explore('Public contributors', 'contributors')] : [])),
    moduleLinks('Settings', tab('Account', '/account'), ...(canManage ? [tab('Diagnostics', '/hq/diagnostics')] : [])),
  ];
  const aliases = {
    '/hq/git': '/explore/git', '/hq/architecture': '/explore/architecture', '/hq/docs': '/explore/docs',
    '/hq/knowledge': '/explore/docs', '/hq/members': '/explore/contributors', '/hq/planner': '/hq/impact',
  };
  const target = pathname === '/hq/home' && view === 'inbox' ? '/hq/home?view=inbox' : pathname === '/rexillar' && ['team','mywork','issues'].includes(view)
    ? pathname + '?view=' + view : pathname.startsWith('/rexillar/history/') ? '/explore/git' : pathname;
  const current = !admitted || publicView ? aliases[target] || target : target;
  const safeRepo = /^[\w.-]{1,100}$/.test(repo || '') && !['.', '..'].includes(repo);
  for (const group of modules) {
    for (const item of group.tabs) {
      item.active = item.href === current;
      if (item.context && safeRepo) item.href += (item.href.includes('?') ? '&' : '?') + 'repo=' + encodeURIComponent(repo);
    }
    group.active = group.tabs.some(item => item.active);
    group.href = group.tabs[0].href;
  }
  return modules;
}
