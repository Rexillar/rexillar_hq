import { beforeEach, expect, it, vi } from 'vitest';
import { GET, PATCH } from '@/app/api/rexillar/room-reads/route';
import Member from '@/models/WorkspaceMember';
import Message from '@/models/TeamMessage';
import RoomRead from '@/models/RoomRead';

const user = '507f1f77bcf86cd799439011';
const older = '507f1f77bcf86cd799439012';
const newer = '507f1f77bcf86cd799439013';
vi.mock('@/lib/mongodb', () => ({default:vi.fn()}));
vi.mock('@/lib/require-session', () => ({requireSession:async()=>({session:{userId:'507f1f77bcf86cd799439011'}})}));
vi.mock('@/models/WorkspaceMember', () => ({default:{findOne:vi.fn()}}));
vi.mock('@/models/TeamMessage', () => ({default:{aggregate:vi.fn(),exists:vi.fn()}}));
vi.mock('@/models/RoomRead', () => ({default:{find:vi.fn(),updateOne:vi.fn()}}));

function member(admissionStatus, role = 'CONTRIBUTOR') {
  Member.findOne.mockReturnValue({select:()=>({lean:async()=>({admissionStatus,role})})});
}

const mark = (room, lastRead) => PATCH({json:async()=>({room,lastRead})});

beforeEach(() => {
  vi.resetAllMocks();
  member('ADMITTED');
  RoomRead.find.mockReturnValue({select:()=>({lean:async()=>[{room:'reviews',lastRead:older}]})});
});

it('reports only unread permitted room names, without message content', async () => {
  Message.aggregate.mockResolvedValue([{_id:'reviews',message:older},{_id:'welcome',message:newer}]);
  const response = await GET({});
  expect(await response.json()).toEqual({success:true,data:[{room:'welcome',href:'/hq/room/welcome'}]});
  const match = Message.aggregate.mock.calls[0][0][0].$match;
  expect(match.hiddenFor).toEqual({$ne:user});
  expect(match.channel.$in).not.toContain('maintainers');
  expect(String(match.authorUserId.$ne)).toBe(user);
});

it('denies revoked sessions and keeps public readers out of internal rooms', async () => {
  member('REVOKED');
  expect((await GET({})).status).toBe(403);
  member('PENDING');
  expect((await mark('welcome', newer)).status).toBe(404);
  expect(Message.aggregate).not.toHaveBeenCalled();
  expect(Message.exists).not.toHaveBeenCalled();
});

it('advances an account marker only to a visible message in the named room', async () => {
  Message.exists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  expect((await mark('welcome', newer)).status).toBe(404);
  expect((await mark('welcome', older)).status).toBe(200);
  expect(Message.exists).toHaveBeenLastCalledWith({
    _id:older, channel:'welcome', hiddenFor:{$ne:user}, deletedAt:null, parentId:null,
  });
  const [filter, update] = RoomRead.updateOne.mock.calls[0];
  expect(filter._id).toBe(user + ':welcome');
  expect(String(update.$max.lastRead)).toBe(older);
});
