import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ github: vi.fn(), installed: vi.fn(), integration: vi.fn(), user: vi.fn() }));
vi.mock('@/lib/rexillar', () => ({ REXILLAR_ORG: 'Rexillar', github: mocks.github, hasGitHubAppCredentials: mocks.installed, WorkspaceAccessError: Error }));
vi.mock('@/models/User', () => ({ default: { findById: () => ({ select: () => ({ lean: mocks.user }) }) } }));
vi.mock('@/models/WorkspaceIntegration', () => ({ default: { findOne: () => ({ lean: mocks.integration }) } }));
import { projectNames, resolveReadTarget, readableRepositories, requireReadableRepository } from '@/lib/repository-reads';

describe('repository visibility', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.installed.mockReturnValue(true);
    mocks.integration.mockResolvedValue({ selectedRepositories: ['docs','internal'] });
    mocks.user.mockResolvedValue({ primaryGithubId: '8', githubLogin: 'member' });
    mocks.github.mockImplementation(async path => path.startsWith('/orgs/') ? [] : ({ permission: path.includes('/docs/') ? 'read' : 'none', user: { id: 8 } }));
  });
  it('filters the selected repository list for each user before graph or tree access', async () => {
    expect(await readableRepositories({ userId: 'local' }, 'Rexillar')).toEqual(['docs']);
    await expect(requireReadableRepository({ userId: 'local' }, 'Rexillar', 'internal')).rejects.toThrow();
  });
  it('fails closed on provider errors and identity changes', async () => {
    mocks.github.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({ permission: 'admin', user: { id: 7 } });
    expect(await readableRepositories({ userId: 'local' }, 'Rexillar')).toEqual([]);
  });
});

const publicRepo = { name: 'docs', owner: { login: 'Rexillar' }, private: false };
it.each(['VIEWER','CONTRIBUTOR','MAINTAINER','ADMIN'])('public reads without an installation for %s', async role => {
  mocks.installed.mockReturnValue(false);
  mocks.integration.mockResolvedValue(null);
  mocks.github.mockResolvedValue([publicRepo, {...publicRepo, name:'secret', private:true}, {...publicRepo, name:'foreign',owner:{login:'Elsewhere'}}]);
  expect(await readableRepositories({userId:'local', role}, 'Rexillar')).toEqual(['docs']);
  await expect(resolveReadTarget({userId:'local', role}, 'Rexillar','secret')).rejects.toThrow();
});
it('selects a readable default while respecting configured scope', async () => {
  mocks.installed.mockReturnValue(false);
  mocks.integration.mockResolvedValue({selectedRepositories:['secret','docs']});
  mocks.github.mockResolvedValue([publicRepo, {...publicRepo,name:'unselected'}]);
  expect(await resolveReadTarget({userId:'local'}, 'Rexillar','')).toEqual({repo:'docs',allowed:['docs']});
});
it('distinguishes provider failure from empty scope', async () => {
  mocks.integration.mockResolvedValue(null);
  mocks.github.mockRejectedValue(new Error('offline'));
  await expect(readableRepositories({userId:'local'}, 'Rexillar')).rejects.toThrow(/verified/);
});

it('resolves the previous HQ name only inside a verified project scope', async()=>{
  mocks.installed.mockReturnValue(false);
  mocks.integration.mockResolvedValue({selectedRepositories:['rexillar_app']});
  mocks.github.mockResolvedValue([{...publicRepo,id:1491127230,name:'rexillar_hq'}]);
  const user={userId:'local'};
  expect(await resolveReadTarget(user,'Rexillar','rexillar_app')).toEqual({repo:'rexillar_hq',allowed:['rexillar_hq']});
  const repos=await readableRepositories(user,'Rexillar');
  expect(projectNames(repos)).toContain('rexillar_app');
  expect(projectNames(['rexillar_hq'])).not.toContain('rexillar_app');
  mocks.github.mockResolvedValue([{...publicRepo,id:2,name:'rexillar_hq'}]);
  await expect(resolveReadTarget(user,'Rexillar','rexillar_app')).rejects.toThrow();
});
