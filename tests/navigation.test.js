import { describe, expect, it } from 'vitest';
import { workspaceNavigation } from '@/lib/workspace-navigation';

const map = (pathname, extra) => workspaceNavigation({ pathname, admitted: true, ...extra });
const links = groups => groups.flatMap(group => group.tabs).map(item => item.href);

describe('workspace navigation', () => {
  it('keeps the eight modules stable across roles', () => {
    for (const admitted of [false, true]) {
      const groups = map('/hq', { admitted });
      expect(groups.map(group => group.label)).toEqual(['Home','My Work','Projects','Code','Documentation','Intelligence','Community','Settings']);
      expect(new Set(links(groups)).size).toBe(links(groups).length);
    }
  });
  it('preserves project deep links and query-based destinations', () => {
    const projects = map('/hq/projects/p1/board').find(group => group.active);
    expect(projects.label).toBe('Projects');
    expect(links([projects])).toContain('/hq/projects/p1');
    expect(map('/rexillar', { view: 'mywork' }).find(group => group.active).label).toBe('My Work');
    expect(map('/rexillar', { view: 'issues' }).find(group => group.active).label).toBe('Projects');
  });
  it('scopes private tools and retains repository names', () => {
    expect(links(map('/hq/git', { repo: 'my-repo' }))).toContain('/hq/docs?repo=my-repo');
    expect(links(map('/hq/git', { repo: '../bad' }))).toContain('/hq/docs');
    for (const url of ['/hq/diagnostics', '/hq/room/maintainers']) {
      expect(links(map('/hq'))).not.toContain(url);
      expect(links(map('/hq', { canManage: true }))).toContain(url);
    }
    const reader = map('/explore/git', { admitted: false, publicView: true, repo: 'public' });
    expect(links(reader)).toContain('/explore/docs?repo=public');
    expect(links(reader)).not.toContain('/team');
  });
});
