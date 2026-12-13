import {vi,it,expect} from 'vitest';
const mocks=vi.hoisted(()=>({update:vi.fn(),manager:vi.fn()}));
vi.mock('@/lib/mongodb',()=>({default:async()=>{}}));
vi.mock('@/lib/require-session',()=>({requireSession:async()=>({session:{userId:'local'}})}));
vi.mock('@/lib/rexillar',()=>({REXILLAR_ORG:'Rexillar',requireMaintainer:mocks.manager}));
vi.mock('@/lib/project-reads',()=>({projectScope:async()=>({repositories:['example']})}));
vi.mock('@/lib/repository-reads',()=>({projectRepositoryFilter:names=>({repositoryNames:names})}));
vi.mock('@/models/OrganizationProject',()=>({default:{findOneAndUpdate:mocks.update}}));
import { PATCH } from '@/app/api/hq/projects/[id]/route';
const claim=(extra={})=>PATCH({json:async()=>({assignToMe:true,...extra})},{params:{id:'a'.repeat(24)}});
it.each(['ADMIN','MAINTAINER'])('claims with the signed-in identity as %s',async role=>{
  mocks.manager.mockResolvedValue({role,githubLogin:'alex'});
  mocks.update.mockResolvedValue({ownerGithubLogin:'alex'});
  expect((await claim()).status).toBe(200);
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({repositoryNames:['example'],ownerUserId:null,ownerGithubLogin:{$in:[null,'']}}),{$set:{ownerUserId:'local',ownerGithubLogin:'alex'}},{new:true});
  mocks.update.mockResolvedValue(null);
  expect((await claim()).status).toBe(409);
  expect((await claim({ownerUserId:'other'})).status).toBe(400);
});
it('rejects non-managers before mutation',async()=>{
  mocks.update.mockClear();
  mocks.manager.mockRejectedValue(Object.assign(new Error('Denied'),{status:403}));
  expect((await claim()).status).toBe(403);
  expect(mocks.update).not.toHaveBeenCalled();
});
