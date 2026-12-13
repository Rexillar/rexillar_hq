import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/rexillar/webhook/route';
import { GET, PATCH } from '@/app/api/rexillar/inbox/route';
import { syncRexillarRepositories, webhookValid } from '@/lib/rexillar';
import Delivery from '@/models/WebhookDelivery';
import Member from '@/models/WorkspaceMember';
import Message from '@/models/TeamMessage';
import State from '@/models/InboxState';
import { readableRepositories } from '@/lib/repository-reads';
import User from '@/models/User';

vi.mock('@/lib/mongodb',()=>({default:vi.fn()}));
vi.mock('@/lib/require-session',()=>({requireSession:async()=>({session:{userId:'u1'}})}));
vi.mock('@/lib/rexillar',()=>({REXILLAR_ORG:'Rexillar',syncRexillarRepositories:vi.fn(),webhookValid:vi.fn()}));
vi.mock('@/models/WebhookDelivery',()=>({default:{exists:vi.fn(),create:vi.fn()}}));
vi.mock('@/models/WorkspaceMember',()=>({default:{findOne:vi.fn(),updateMany:vi.fn(),updateOne:vi.fn()}}));
vi.mock('@/models/User',()=>({default:{findOne:vi.fn()}}));
vi.mock('@/models/TeamMessage',()=>({default:{find:vi.fn(),distinct:vi.fn()}}));
vi.mock('@/models/InboxState',()=>({default:{find:vi.fn(),updateOne:vi.fn()}}));
vi.mock('@/lib/repository-reads',()=>({readableRepositories:vi.fn(),projectRepositoryFilter:vi.fn()}));

function hook(action='opened') {
  return POST(new Request('https://example.test/webhook',{method:'POST',headers:{
    'x-github-delivery':'delivery','x-github-event':'issues','x-hub-signature-256':'signed'},
    body:JSON.stringify({action,repository:{name:'hq',owner:{login:'Rexillar'}}})}));
}
beforeEach(()=>{
  vi.resetAllMocks();
  webhookValid.mockReturnValue(true);
});
it('rejects unsigned events and skips completed deliveries',async()=>{
  webhookValid.mockReturnValueOnce(false);
  expect((await hook()).status).toBe(401);
  Delivery.exists.mockResolvedValueOnce(true);
  expect(await (await hook()).json()).toMatchObject({duplicate:true});
  expect(syncRexillarRepositories).not.toHaveBeenCalled();
});
it('leaves failed deliveries retryable and refreshes current state even for an outdated close event',async()=>{
  syncRexillarRepositories.mockResolvedValueOnce({complete:false}).mockResolvedValueOnce({complete:true,repositories:['hq']});
  expect((await hook('closed')).status).toBe(503);
  expect(Delivery.create).not.toHaveBeenCalled();
  expect((await hook('closed')).status).toBe(200);
  expect(syncRexillarRepositories).toHaveBeenCalledWith('Rexillar','hq');
  expect(Delivery.create).toHaveBeenCalledTimes(1);
});
function inboxFixture(admissionStatus,rows=[]) {
  Member.findOne.mockReturnValue({select:()=>({lean:async()=>({admissionStatus,role:'CONTRIBUTOR'})})});
  Message.distinct.mockResolvedValue([]);
  Message.find.mockReturnValue({select:()=>({sort:()=>({limit:()=>({lean:async()=>rows})})})});
  State.find.mockReturnValue({lean:async()=>[]});
}
const request={url:'https://example.test/inbox?compact=1'};
const change=(id,status)=>PATCH({json:async()=>({id,status,userId:'somebody-else'})});
const review={_id:'msg',reviewerId:'u1',body:'Check pagination',reviewState:'OPEN',authorName:'Jo'};
it('hides resolved requests and replies to hidden roots and scopes read state to the signed-in recipient',async()=>{
  inboxFixture('ADMITTED',[review,{...review,_id:'done',reviewState:'RESOLVED'},{...review,_id:'reply',parentId:'hidden'}]);
  const response=await (await GET(request)).json();
  expect(response.data).toHaveLength(1);
  expect(response.data[0]).toMatchObject({kind:'Reviews',status:'unread',href:'/hq/room/reviews?thread=msg'});
  expect((await change('message-msg','done')).status).toBe(200);
  expect(State.updateOne).toHaveBeenCalledWith({_id:'u1:message-msg'},{$set:{item:'message-msg',userId:'u1',status:'done'}},{upsert:true});
  expect((await change('message-done','done')).status).toBe(404);
  expect((await change({},'read')).status).toBe(400);
});
it('does not load assignments for public readers or serve revoked users',async()=>{
  inboxFixture('REVOKED');
  expect((await GET(request)).status).toBe(403);
  expect(Message.find).not.toHaveBeenCalled();
  inboxFixture('PENDING');
  expect((await GET({url:'https://example.test/inbox'})).status).toBe(200);
  expect(readableRepositories).not.toHaveBeenCalled();
  expect(Message.find.mock.calls[0][0].$or).toHaveLength(1);
});
it('shows authorized discussion items when work verification is unavailable',async()=>{
  inboxFixture('ADMITTED',[review]);
  readableRepositories.mockRejectedValueOnce(new Error('offline'));
  expect(await (await GET({url:'https://example.test/inbox'})).json()).toMatchObject({partial:true,data:[{id:'message-msg'}]});
});
it('links admitted members to room mentions and excludes the maintainers room', async () => {
  inboxFixture('ADMITTED', [{ _id:'welcome', body:'Welcome to the workspace', channel:'welcome', mentionRecipients:['u1'] }]);
  const response = await (await GET(request)).json();
  expect(Message.find.mock.calls[0][0].channel.$in).toContain('welcome');
  expect(Message.find.mock.calls[0][0].channel.$in).not.toContain('maintainers');
  expect(response.data[0]).toMatchObject({ kind:'Mentions', href:'/hq/room/welcome?thread=welcome' });
});
it('revokes removed organization members idempotently via webhook',async()=>{
  Member.updateMany.mockResolvedValueOnce({modifiedCount:1});
  const res = await POST(new Request('https://example.test/webhook',{method:'POST',headers:{
    'x-github-delivery':'del-rev','x-github-event':'organization','x-hub-signature-256':'signed'},
    body:JSON.stringify({action:'member_removed',organization:{login:'Rexillar'},membership:{user:{login:'Alice'}}})}));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({success:true,revoked:true});
  expect(Member.updateMany).toHaveBeenCalledWith({githubLogin:'alice'},{$set:{admissionStatus:'REVOKED'}});
});
it('matches an organization removal by stable identity after a handle changes', async () => {
  User.findOne.mockReturnValue({ select:()=>({ lean:async()=>({ _id:'linked-account' }) }) });
  Member.updateOne.mockResolvedValue({upsertedCount:1});
  const response = await POST(new Request('https://example.test/webhook',{method:'POST',headers:{
    'x-github-delivery':'renamed-member','x-github-event':'organization','x-hub-signature-256':'signed'},
    body:JSON.stringify({action:'member_removed',organization:{login:'Rexillar'},membership:{user:{id:42,login:'renamed'}}})}));
  expect(response.status).toBe(200);
  expect(User.findOne).toHaveBeenCalledWith({primaryGithubId:'42'});
  expect(Member.updateOne).toHaveBeenCalledWith({userId:'linked-account'},{
    $set:{admissionStatus:'REVOKED'}, $setOnInsert:{githubLogin:'renamed'},
  }, {upsert:true});
});
