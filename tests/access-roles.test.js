import { expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ provider:vi.fn(), member:vi.fn(), find:vi.fn(), sync:vi.fn(), update:vi.fn() }));
vi.mock('@/lib/require-session', () => ({requireSession: async () => ({session:{userId:'local'}})}));
vi.mock('@/lib/mongodb', () => ({default:async () => {}}));
vi.mock('@/lib/rexillar', () => ({
  REXILLAR_ORG:'Rexillar', getActiveOrg:async () => 'Rexillar', memberFor:m.member, syncRexillarRepositories:m.sync,
  github:m.provider, hasGitHubAppCredentials:() => false, WorkspaceAccessError:class extends Error { constructor(message,status){super(message);this.status=status;} }
}));
vi.mock('@/models/User', () => ({default:{}}));
vi.mock('@/models/OrganizationTask', () => ({default:{}}));
vi.mock('@/models/WorkspaceIntegration', () => ({default:{findOne:()=>({lean:async()=>null})}}));
vi.mock('@/models/GitHubRecord', () => ({default:{countDocuments: async()=>4,find:m.find}}));
vi.mock('@/models/WorkspaceMember', () => ({default:{
  find:()=>({select:()=>({lean:async()=>[]})}),findByIdAndUpdate:m.update
}}));
import { GET as queue } from '@/app/api/rexillar/triage/route';
import { POST as sync } from '@/app/api/rexillar/sync/route';
import { PATCH as changeRole } from '@/app/api/hq/members/route';

it.each(['VIEWER','CONTRIBUTOR','MAINTAINER','ADMIN'])('%s reads issues and PRs with independent sync and role permissions', async role => {
  vi.clearAllMocks();
  m.provider.mockResolvedValue([{name:'docs',private:false,owner:{login:'Rexillar'}}]);
  m.member.mockResolvedValue({role});
  const rows = ['issue','pull','pull','issue'].map(kind=>({kind,repository:'docs'}));
  m.find.mockReturnValue({select:()=>({sort:()=>({lean:async()=>rows})})});
  m.update.mockReturnValue({lean:async()=>({role:'VIEWER'})});
  const response = await queue(new Request('https://example.org/api/rexillar/triage'));
  expect((await response.json()).data).toHaveLength(4);
  expect(m.find).toHaveBeenCalledWith({org:'Rexillar',repository:{$in:['docs']},kind:{$in:['issue','pull']},state:'open'});
  expect((await queue(new Request('https://example.org/api/rexillar/triage?repository=hidden'))).status).toBe(403);
  const manager = ['ADMIN','MAINTAINER'].includes(role);
  expect((await sync({})).status).toBe(manager ? 200 : 403);
  expect(m.sync).toHaveBeenCalledTimes(manager ? 1 : 0);
  const update = await changeRole({json:async()=>({memberId:'a'.repeat(24),role:'VIEWER'})});
  expect(update.status).toBe(role === 'ADMIN' ? 200 : 403);
  expect(m.update).toHaveBeenCalledTimes(role === 'ADMIN' ? 1 : 0);
});

vi.mock('@/models/OrganizationProject', () => ({ default:{find:()=>({sort:()=>({lean:async()=>[
  {name:'Internal',repositoryNames:[]}, {name:'Docs',repositoryNames:['docs']}, {name:'Restricted',repositoryNames:['docs','secret']}
]})})} }));
import { GET as projects } from '@/app/api/hq/projects/route';
it('keeps unlinked projects available during an outage and restores only verified links', async () => {
  const request = new Request('https://example.org/api/hq/projects');
  m.member.mockResolvedValue({role:'VIEWER'});
  m.provider.mockRejectedValueOnce(new Error('limited'));
  const partial = await (await projects(request)).json();
  expect(partial.repositoryCheckUnavailable).toBe(true);
  expect(partial.data.map(p=>p.name)).toEqual(['Internal']);
  m.provider.mockResolvedValue([{name:'docs',private:false,owner:{login:'Rexillar'}}]);
  const restored = await (await projects(request)).json();
  expect(restored.data.map(p=>p.name)).toEqual(['Internal','Docs']);
  m.member.mockRejectedValueOnce(Object.assign(new Error('Revoked'),{status:403}));
  expect((await projects(request)).status).toBe(403);
});
