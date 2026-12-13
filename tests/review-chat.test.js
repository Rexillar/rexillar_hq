import { beforeEach, expect, it, vi } from 'vitest';
import { reviewLink } from '@/lib/review-link';
import { POST, GET, PATCH, DELETE } from '@/app/api/rexillar/messages/route';
import { github, memberFor } from '@/lib/rexillar';
import Member from '@/models/WorkspaceMember';
import Message from '@/models/TeamMessage';
import Throttle from '@/models/ChatThrottle';

vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/require-session', () => ({ requireSession: async () => ({ session: { userId: 'u1', name: 'Test' } }) }));
vi.mock('@/lib/rexillar', () => ({ github: vi.fn(), memberFor: vi.fn() }));
vi.mock('@/models/WorkspaceMember', () => ({ default: { findOne: vi.fn(), find: vi.fn() } }));
vi.mock('@/models/TeamMessage', () => ({ default: { findOne:vi.fn(), findOneAndUpdate:vi.fn(), create: vi.fn(), aggregate:vi.fn(), exists: vi.fn(), find: vi.fn() } }));
vi.mock('@/models/ChatThrottle', () => ({ default: { findOneAndUpdate: vi.fn() } }));

const post = (extra = {}) => POST({ json: async () => ({ channel: 'reviews', body: 'Check this', ...extra }) });
function member(value) {
  Member.findOne.mockReturnValue({ select: () => ({ lean: async () => value }) });
}
beforeEach(() => {
  vi.resetAllMocks();
  member(null);
  Message.create.mockResolvedValue({ _id: 'm' });
});
it('normalizes short tags and rejects external and malformed links', () => {
  expect(reviewLink('app@DEADbee').url).toBe('https://github.com/Rexillar/app/commit/deadbee');
  expect(reviewLink('https://github.com/Rexillar/app/pull/23#discussion').id).toBe('23');
  for (const tag of ['../@abc1234', '..@deadbee', 'app@123', 'https://github.com/other/app/issues/1', 'https://github.com/Rexillar/app/commit/main']) expect(reviewLink(tag)).toBeNull();
});
it('allows ordinary signed-in reviewers and saves public insights', async () => {
  github.mockResolvedValueOnce({ private: false, visibility: 'public', owner: { login: 'Rexillar' } })
    .mockResolvedValueOnce({ sha: 'deadbee123', commit: { message: 'Fix\nBody' }, stats: { additions: 4, deletions: 1 }, files: [{ filename: 'a.js' }] });
  expect((await post({ githubUrl: 'app@deadbee' })).status).toBe(200);
  expect(memberFor).not.toHaveBeenCalled();
  expect(Message.create.mock.calls[0][0].insight).toEqual({ title: 'Fix', additions: 4, deletions: 1, paths: ['a.js'] });
});
it('never fetches private commit details', async () => {
  github.mockResolvedValue({ private: true });
  expect((await post({ githubUrl: 'app@deadbee' })).status).toBe(422);
  expect(github).toHaveBeenCalledTimes(1);
  expect(Message.create).not.toHaveBeenCalled();
});
it('keeps internal rooms gated', async () => {
  memberFor.mockRejectedValue({ status: 403 });
  expect((await post({ channel: 'team-work' })).status).toBe(403);
  expect(Message.create).not.toHaveBeenCalled();
});
it('blocks revoked accounts and viewer writes', async () => {
  for (const value of [{ admissionStatus: 'REVOKED' }, { role: 'VIEWER' }]) {
    member(value);
    expect((await post()).status).toBe(403);
  }
});
it('checks parent in the same channel and only allows root messages', async () => {
  const parentId = 'a'.repeat(24);
  expect((await post({ parentId })).status).toBe(404);
  expect(Message.exists).toHaveBeenCalledWith({ channel: 'reviews', hiddenFor:{$ne:'u1'}, _id: parentId, parentId: null });
});
it('shares the ten-slot send limit with clients that omit a send ID', async () => {
  Throttle.findOneAndUpdate.mockRejectedValue({ code: 11000 });
  expect((await post({ githubUrl: 'app@deadbee' })).status).toBe(429);
  expect(github).not.toHaveBeenCalled();
  expect(Throttle.findOneAndUpdate.mock.calls.map(([filter]) => filter._id))
    .toEqual(Array.from({ length: 10 }, (_, n) => 'send:u1:' + n));
});
it('allows only ten concurrent sends across clients with and without a send ID', async () => {
  const slots = new Set();
  Throttle.findOneAndUpdate.mockImplementation(async ({ _id }) => {
    if (slots.has(_id)) throw { code: 11000 };
    slots.add(_id);
    return {};
  });
  Message.findOne.mockReturnValue({ select: () => ({ lean: async () => null }) });
  const responses = await Promise.all(Array.from({ length: 14 }, (_, index) => post({
    body: 'Concurrent message ' + index,
    ...(index % 2 === 0 ? { clientId: 'device-message-id-' + index } : {}),
  })));
  expect(responses.filter(response => response.status === 200)).toHaveLength(10);
  expect(responses.filter(response => response.status === 429)).toHaveLength(4);
  expect(Message.create).toHaveBeenCalledTimes(10);
});
it('refreshes the root feed without GitHub calls or replies', async () => {
  Message.find.mockReturnValue({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }) });
  expect((await GET({ url: 'https://hq.test/api/rexillar/messages?channel=reviews' })).status).toBe(200);
  expect(Message.find).toHaveBeenCalledWith({ channel: 'reviews', hiddenFor:{$ne:'u1'}, parentId: null });
  expect(github).not.toHaveBeenCalled();
});
it('uses one lookahead row to distinguish an exact final page from more history', async () => {
  const limit = vi.fn();
  const rows = Array.from({length:51}, (_, index) => ({_id:String(51-index).padStart(24,'0')}));
  Message.aggregate.mockResolvedValue([]);
  Message.find.mockReturnValue({select:()=>({sort:()=>({limit})})});
  limit.mockReturnValueOnce({lean:async()=>rows.slice()}).mockReturnValueOnce({lean:async()=>rows.slice(1)});
  const latest = await (await GET({url:'https://hq.test/?channel=reviews'})).json();
  const final = await (await GET({url:'https://hq.test/?channel=reviews&before=' + rows[0]._id})).json();
  expect(latest.more).toBe(true);
  expect(latest.data).toHaveLength(50);
  expect(final.more).toBe(false);
  expect(final.data).toHaveLength(50);
  expect(limit.mock.calls).toEqual([[51],[51]]);
});

function admitted(rows) {
  member({admissionStatus:'ADMITTED',role:'ADMIN'});
  Member.find.mockReturnValue({select:()=>({lean:async()=>rows})});
}
it('resolves mentors and direct self mentions once without trusting client IDs',async()=>{
  admitted([{userId:'u1',githubLogin:'alex',isMentor:true},{userId:'u2',githubLogin:'jo',role:'MENTOR'}]);
  expect((await post({body:'@Mentor @alex @alex repo@deadbee test@example.com',mentionRecipients:['forged']})).status).toBe(200);
  expect(Member.find).toHaveBeenCalledWith({admissionStatus:'ADMITTED',githubLogin:{$ne:''}});
  expect(Message.create).toHaveBeenCalledWith(expect.objectContaining({mentionTags:['mentor','alex'],mentionRecipients:['u1','u2']}));
});
it('blocks unadmitted directory reads and group tags',async()=>{
  expect((await GET({url:'https://hq.test/?channel=reviews&mentions=1'})).status).toBe(403);
  expect((await post({body:'@mentor'})).status).toBe(403);
  expect(Member.find).not.toHaveBeenCalled();
});
it('rejects missing mentors and more than five unique tags',async()=>{
  admitted([]);
  expect((await post({body:'@mentor'})).status).toBe(400);
  expect((await post({body:'@a @b @c @d @e @f'})).status).toBe(400);
  expect(Message.create).not.toHaveBeenCalled();
});
it('keeps recipient and author IDs private while flagging thread mentions',async()=>{
  admitted([]);
  Message.find.mockReturnValue({select:()=>({sort:()=>({limit:()=>({lean:async()=>[{_id:'root',mentionRecipients:['u1'],authorUserId:'u2'}]})})})});
  Message.aggregate.mockResolvedValue([{_id:'root',count:1,tagged:true}]);
  const result=await (await GET({url:'https://hq.test/?channel=reviews'})).json();
  expect(result.data).toEqual([{_id:'root',canEdit:false,canRemove:true,mentioned:true,replies:1,mentionedInThread:true}]);
});

const mutate = (handler, changes={}) => handler({json:async()=>({id:'a'.repeat(24),channel:'reviews',scope:'everyone',body:'Corrected',editedAt:null,...changes})});
it('restricts edits to the author, room, parent and original version even for owners',async()=>{
  admitted([]);
  Message.findOneAndUpdate.mockResolvedValue({});
  expect((await mutate(PATCH,{authorUserId:'other'})).status).toBe(200);
  const [filter,update]=Message.findOneAndUpdate.mock.calls[0];
  expect(filter).toMatchObject({authorUserId:'u1',channel:'reviews',parentId:null,deletedAt:null,editedAt:null});
  expect(update.$set).toMatchObject({body:'Corrected',mentionTags:[],mentionRecipients:[]});
  Message.findOneAndUpdate.mockResolvedValue(null);
  expect((await mutate(PATCH)).status).toBe(409);
});
it('redacts only the signed-in author’s own message for regular contributors',async()=>{
  member({role:'CONTRIBUTOR',admissionStatus:'ADMITTED'});
  Message.findOneAndUpdate.mockResolvedValue({});
  expect((await mutate(DELETE)).status).toBe(200);
  const [filter,update]=Message.findOneAndUpdate.mock.calls[0];
  expect(filter.authorUserId).toBe('u1');
  expect(update.$set).toMatchObject({body:'Message deleted',githubUrl:'',removedBy:'u1'});
  expect(update.$unset).toMatchObject({insight:1,mentionRecipients:1,mentionTags:1});
});
it('logs admitted moderator removal on the redacted reply without deleting the thread',async()=>{
  member({role:'MAINTAINER',admissionStatus:'ADMITTED'});
  Message.exists.mockResolvedValue(true);
  Message.findOneAndUpdate.mockResolvedValue({});
  const parentId='b'.repeat(24);
  expect((await mutate(DELETE,{parentId})).status).toBe(200);
  const [filter,update]=Message.findOneAndUpdate.mock.calls[0];
  expect(filter).not.toHaveProperty('authorUserId');
  expect(filter.parentId).toBe(parentId);
  expect(update.$set.removedBy).toBe('u1');
  expect(update.$set.deletedAt).toBeInstanceOf(Date);
});
it('permits a viewer to hide only their own copy',async()=>{
  member({role:'VIEWER',admissionStatus:'ADMITTED'});
  Message.findOneAndUpdate.mockResolvedValue({});
  expect((await mutate(PATCH)).status).toBe(403);
  expect((await mutate(DELETE)).status).toBe(403);
  expect((await mutate(DELETE,{scope:'me'})).status).toBe(200);
  expect(Message.findOneAndUpdate.mock.calls[0][1]).toEqual({$addToSet:{hiddenFor:'u1'}});
});
it('rejects invalid IDs, ambiguous deletion and revoked access',async()=>{
  expect((await mutate(DELETE,{scope:null})).status).toBe(400);
  expect((await mutate(PATCH,{id:'invalid'})).status).toBe(400);
  member({role:'ADMIN',admissionStatus:'REVOKED'});
  expect((await mutate(DELETE)).status).toBe(403);
  expect(Message.findOneAndUpdate).not.toHaveBeenCalled();
});

it('acknowledges a lost send response without a second write or GitHub lookup',async()=>{
  const clientId='unique-delivery-123';
  Message.findOne.mockReturnValue({select:()=>({lean:async()=>({_id:'saved'})})});
  const response=await post({clientId,githubUrl:'app@deadbee'});
  expect(await response.json()).toMatchObject({success:true,replayed:true,data:{_id:'saved'}});
  expect(Message.findOne).toHaveBeenCalledWith({sendKey:'u1:'+clientId,authorUserId:'u1'});
  expect(Message.create).not.toHaveBeenCalled();
  expect(Throttle.findOneAndUpdate).not.toHaveBeenCalled();
  expect(github).not.toHaveBeenCalled();
});
it('only assigns a request to an eligible directory entry', async()=>{
  const request={review:true,githubUrl:'app@deadbee',reviewer:'jo',reviewerId:'forged'};
  expect((await post(request)).status).toBe(403);
  admitted([{userId:'u2',githubLogin:'jo',role:'VIEWER'}]);
  expect((await post(request)).status).toBe(400);
  admitted([{userId:'u2',githubLogin:'jo',role:'CONTRIBUTOR'}]);
  github.mockResolvedValueOnce({private:false,visibility:'public',owner:{login:'Rexillar'}})
    .mockResolvedValueOnce({sha:'deadbeef',commit:{message:'Fix'},stats:{additions:1,deletions:0},files:[]});
  expect((await post(request)).status).toBe(200);
  expect(Message.create).toHaveBeenCalledWith(expect.objectContaining({reviewerId:'u2',reviewerLogin:'jo',reviewState:'OPEN'}));
});
it('restricts review transitions to the requester or current admitted reviewer and checks the previous state',async()=>{
  admitted([]);
  Message.findOneAndUpdate.mockResolvedValueOnce({}).mockResolvedValueOnce(null);
  expect((await mutate(PATCH,{reviewState:'RESOLVED'})).status).toBe(200);
  const [target,update]=Message.findOneAndUpdate.mock.calls[0];
  expect(target).toMatchObject({reviewState:'OPEN',parentId:null,deletedAt:null,$or:[{authorUserId:'u1'},{reviewerId:'u1'}]});
  expect(update.$set.resolvedAt).toBeInstanceOf(Date);
  member(null);
  expect((await mutate(PATCH,{reviewState:'OPEN'})).status).toBe(409);
  expect(Message.findOneAndUpdate.mock.calls[1][0].$or).toEqual([{authorUserId:'u1'}]);
});

it('does not create a review for a missing public change',async()=>{
  github.mockResolvedValueOnce({private:false,visibility:'public',owner:{login:'Rexillar'}}).mockRejectedValueOnce(new Error('unavailable'));
  const result=await post({githubUrl:'https://github.com/Rexillar/app/pull/55',review:true});
  expect(result.status).toBe(422);
  expect(Message.create).not.toHaveBeenCalled();
});
it('lets a client retry an interrupted write with the same send key',async()=>{
  Message.findOne.mockReturnValue({select:()=>({lean:async()=>null})});
  Message.create.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({_id:'saved'});
  const clientId='unique-attempt-1234';
  expect((await post({clientId})).status).toBe(500);
  expect((await post({clientId})).status).toBe(200);
  expect(Message.create.mock.calls.map(([row])=>row.sendKey)).toEqual(['u1:'+clientId,'u1:'+clientId]);
});
it('enforces room-specific posting rules for announcements and welcome',async()=>{
  Message.find.mockReturnValue({select:()=>({sort:()=>({limit:()=>({lean:async()=>[]})})})});
  memberFor.mockResolvedValue({admissionStatus:'ADMITTED',role:'CONTRIBUTOR'});
  expect((await GET({url:'https://hq.test/?channel=announcements'})).status).toBe(200);
  expect((await post({channel:'announcements'})).status).toBe(403);
  expect((await post({channel:'welcome'})).status).toBe(200);

  memberFor.mockResolvedValue({admissionStatus:'ADMITTED',role:'MAINTAINER'});
  expect((await post({channel:'announcements'})).status).toBe(200);

  memberFor.mockResolvedValue({admissionStatus:'ADMITTED',role:'VIEWER'});
  expect((await post({channel:'welcome'})).status).toBe(403);
});
it('toggles message reactions once per user without leaking userIds',async()=>{
  admitted([]);
  Message.findOne.mockResolvedValueOnce({ _id: 'a'.repeat(24), reactions: [{ emoji: '👍', userIds: ['u2'] }] });
  Message.findOneAndUpdate.mockResolvedValueOnce({});
  const res = await mutate(PATCH, { reaction: '👍' });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ success: true, reactions: [{ emoji: '👍', count: 2, reacted: true }] });
});

it('scopes mention suggestions and keeps room access read only for viewers', async () => {
  const directory = channel => GET({ url: 'https://hq.test/?mentions=1&channel=' + channel });
  Member.find.mockReturnValue({ select: () => ({ lean: async () => [] }) });
  memberFor.mockResolvedValue({ role: 'CONTRIBUTOR' });
  expect((await directory('welcome')).status).toBe(200);
  expect((await directory('announcements')).status).toBe(403);
  expect((await directory('maintainers')).status).toBe(403);
  memberFor.mockResolvedValue({ role: 'VIEWER' });
  expect((await directory('welcome')).status).toBe(403);
  memberFor.mockResolvedValue({ role: 'MAINTAINER' });
  expect((await directory('announcements')).status).toBe(200);
  expect((await directory('maintainers')).status).toBe(200);
  expect(Member.find).toHaveBeenLastCalledWith({
    admissionStatus: 'ADMITTED', githubLogin: { $ne: '' }, role: { $in: ['ADMIN', 'MAINTAINER'] },
  });
  memberFor.mockRejectedValue({ status: 403 });
  expect((await directory('welcome')).status).toBe(403);
  expect((await post({ channel: 'welcome' })).status).toBe(403);
});

it('retries a reaction when a different participant updates it first', async () => {
  admitted([]);
  Message.findOne.mockResolvedValueOnce({ __v: 4, reactions: [] })
    .mockResolvedValueOnce({ __v: 5, reactions: [{ emoji: '👍', userIds: ['u2'] }] });
  Message.findOneAndUpdate.mockResolvedValueOnce(null).mockResolvedValueOnce({});
  const res = await mutate(PATCH, { reaction: '👍' });
  expect(Message.findOneAndUpdate.mock.calls.map(([filter]) => filter.__v)).toEqual([4, 5]);
  expect(await res.json()).toEqual({ success: true, reactions: [{ emoji: '👍', count: 2, reacted: true }] });
});
