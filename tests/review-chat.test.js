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
vi.mock('@/models/TeamMessage', () => ({ default: { findOneAndUpdate:vi.fn(), create: vi.fn(), aggregate:vi.fn(), exists: vi.fn(), find: vi.fn() } }));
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
  await post({ githubUrl: 'app@deadbee' });
  expect(github).toHaveBeenCalledTimes(1);
  expect(Message.create.mock.calls[0][0].insight).toBeUndefined();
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
it('rejects a duplicate before contacting GitHub', async () => {
  Throttle.findOneAndUpdate.mockResolvedValueOnce({}).mockRejectedValueOnce({ code: 11000 });
  expect((await post({ githubUrl: 'app@deadbee' })).status).toBe(429);
  expect(github).not.toHaveBeenCalled();
});
it('refreshes the root feed without GitHub calls or replies', async () => {
  Message.find.mockReturnValue({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }) });
  expect((await GET({ url: 'https://hq.test/api/rexillar/messages?channel=reviews' })).status).toBe(200);
  expect(Message.find).toHaveBeenCalledWith({ channel: 'reviews', hiddenFor:{$ne:'u1'}, parentId: null });
  expect(github).not.toHaveBeenCalled();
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
