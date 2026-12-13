import RepositorySync from '@/models/RepositorySync';
import WorkspaceIntegration from '@/models/WorkspaceIntegration';
import { expect, it, vi } from 'vitest';
import { readPages, syncSingleRepository, syncRexillarRepositories } from '@/lib/rexillar';
import { canonicalName } from '@/lib/repo-identity';
import { workspacePolicy } from '@/lib/workspace-policy';
import { searchBatch } from '@/lib/document-search';

const makeRows = count => Array.from({ length: count }, (_,i)=>({id:i+1,number:i+1,state:'open'}));
function paginate(rows) {
  return async path => {
    const url = new URL(path, 'https://api.github.test');
    expect(url.searchParams.get('per_page')).toBe('100');
    const start = (Number(url.searchParams.get('page'))-1)*100;
    return rows.slice(start,start+100);
  };
}

it.each([0,99,100,101,250])('collects all %i GitHub items before deciding which records to close', async count=>{
  const rows = makeRows(count);
  const records = {bulkWrite:vi.fn()};
  const fetch = path => path.includes('/pulls?') ? [] : paginate(rows)(path);
  const result = await syncSingleRepository('Rexillar','hq',fetch,records);
  expect(result.records).toBe(count);
  const [ops,options] = records.bulkWrite.mock.calls[0];
  expect(options.ordered).toBe(true);
  expect(ops).toHaveLength(count+2);
  expect(ops[count].updateMany.filter.githubId.$nin).toEqual(rows.map(r=>r.id));
});
it('separates GitHub pull requests included in the issues feed',async()=>{
  const records = {bulkWrite:vi.fn()};
  const result = await syncSingleRepository('Rexillar','hq',path=>path.includes('/pulls?')
    ? [{id:200,number:2}] : [{id:1,number:1},{id:2,number:2,pull_request:{}}],records);
  expect(result.records).toBe(2);
  const [issue,pull] = records.bulkWrite.mock.calls[0][0];
  expect(issue.updateOne.filter).toMatchObject({kind:'issue',githubId:1});
  expect(pull.updateOne.filter).toMatchObject({kind:'pull',githubId:200});
});
it.each(['issues','pulls'])('does not write or close records on a failed second %s page',async kind=>{
  const records={bulkWrite:vi.fn()};
  const fetch=async path=>{
    if (!path.includes('/'+kind+'?')) return [];
    if (path.endsWith('page=2')) throw new Error('GitHub unavailable');
    return makeRows(100);
  };
  await expect(syncSingleRepository('Rexillar','hq',fetch,records)).rejects.toThrow('unavailable');
  expect(records.bulkWrite).not.toHaveBeenCalled();
});
it('rejects overlapping and malformed pages', async()=>{
  await expect(readPages('/orgs/Rexillar/repos?type=public',()=>makeRows(100))).rejects.toThrow('changed');
  await expect(readPages('/repos?type=public',()=>({}))).rejects.toThrow('Incomplete');
});
it('only accepts the verified rename when the old name is free',()=>{
  const live={id:1491127230,owner:{login:'Rexillar'},name:'rexillar_hq'};
  expect(canonicalName('rexillar_app',[live])).toBe('rexillar_hq');
  for (const catalog of [[],[{...live,id:1}],[live,{name:'rexillar_app'}],[{...live,owner:{login:'other'}}]]) {
    expect(()=>canonicalName('rexillar_app',catalog)).toThrow();
  }
});
it('keeps revoked administrators and viewers out of management and write actions',()=>{
  vi.stubEnv('REXILLAR_ADMIN_LOGINS','owner');
  try {
    const owner={githubLogin:'owner'};
    expect(workspacePolicy(owner,null).canManage).toBe(true);
    expect(workspacePolicy(owner,{admissionStatus:'REVOKED',role:'ADMIN'})).toMatchObject({admitted:false,canManage:false,reviewWrite:false});
    expect(workspacePolicy({},{admissionStatus:'ADMITTED',role:'VIEWER'})).toMatchObject({admitted:true,canManage:false,reviewWrite:false});
    expect(workspacePolicy({},null)).toMatchObject({admitted:false,canManage:false});
  } finally { vi.unstubAllEnvs(); }
});
it('deduplicates immutable blobs within a repository and follows renames without cross-repository reuse',async()=>{
  const fetch = vi.fn(async sha=>({sha,size:5,encoding:'base64',content:Buffer.from('Hello').toString('base64')}));
  const first = {path:'before.md',sha:'blob1'};
  const second = {...first,path:'after.md'};
  expect((await searchBatch([first,second],'r1','hello',0,fetch)).matches.sort()).toEqual(['after.md','before.md']);
  expect((await searchBatch([second],'r1','hello',0,fetch)).matches).toEqual(['after.md']);
  expect(fetch).toHaveBeenCalledTimes(1);
  await searchBatch([second],'r2','hello',0,fetch);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('reports skipped files and continues at the next batch',async()=>{
  const files = Array.from({length:31},(_,i)=>({sha:String(i),size:200001}));
  expect(await searchBatch(files,'r3','a',0,vi.fn())).toMatchObject({cursor:30,total:31,skipped:30});
  expect(await searchBatch(files,'r3','a',30,vi.fn())).toMatchObject({cursor:31,skipped:1});
});

it('skips a concurrent refresh without clearing the active lease or advancing last success',async()=>{
  const attempt=vi.spyOn(RepositorySync,'findOneAndUpdate').mockRejectedValue({code:11000});
  const release=vi.spyOn(RepositorySync,'updateOne');
  vi.spyOn(WorkspaceIntegration,'findOne').mockReturnValue({lean:async()=>({organization:'Rexillar',selectedRepositories:['hq']})});
  const update=vi.spyOn(WorkspaceIntegration,'findOneAndUpdate').mockResolvedValue({});
  try {
    const result=await syncRexillarRepositories();
    expect(result).toMatchObject({complete:false,repositories:[],failedRepositories:[{repository:'hq'}]});
    expect(attempt.mock.calls[0][0]._id).toBe('Rexillar/hq');
    expect(release).not.toHaveBeenCalled();
    expect(update.mock.calls[0][1].$set).not.toHaveProperty('lastSyncedAt');
  } finally {vi.restoreAllMocks();}
});
