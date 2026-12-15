import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { workspacePolicy } from '@/lib/workspace-policy';
import { readableWorkspaceRooms, workspaceRoomPath } from '@/lib/workspace-rooms';
import WorkspaceMember from '@/models/WorkspaceMember';
import TeamMessage from '@/models/TeamMessage';
import RoomRead from '@/models/RoomRead';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const fail = (error, status) => NextResponse.json({ success:false, error }, { status, headers });
const legacyRoom = ['', null];

async function roomReads(request, changing) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    await dbConnect();
    const user = String(session.userId);
    const member = await WorkspaceMember.findOne({ userId:session.userId }).select('role admissionStatus').lean();
    const policy = workspacePolicy(session, member);
    if (policy.status === 'REVOKED') return fail('Access revoked.', 403);
    const rooms = readableWorkspaceRooms(policy);
    const visible = { hiddenFor:{ $ne:user }, deletedAt:null, parentId:null };
    if (changing) {
      const input = await request.json().catch(() => null);
      if (!rooms.includes(input?.room)) return fail('Room unavailable.', 404);
      if (typeof input.lastRead !== 'string' || !mongoose.isValidObjectId(input.lastRead)) return fail('Invalid message ID.', 400);
      const channel = input.room === 'team-work' ? { $in:['team-work', ...legacyRoom] } : input.room;
      if (!await TeamMessage.exists({ ...visible, channel, _id:input.lastRead })) return fail('Message unavailable.', 404);
      const filter = { _id:user + ':' + input.room };
      const update = {
        $setOnInsert:{ userId:session.userId, room:input.room },
        $max:{ lastRead:new mongoose.Types.ObjectId(input.lastRead) },
      };
      try {
        await RoomRead.updateOne(filter, update, { upsert:true });
      } catch (error) {
        if (error.code !== 11000) throw error;
        await RoomRead.updateOne(filter, update);
      }
      return NextResponse.json({ success:true }, { headers });
    }
    const channel = { $in:rooms.includes('team-work') ? [...rooms, ...legacyRoom] : rooms };
    const [latest, states] = await Promise.all([
      TeamMessage.aggregate([
        { $match:{ ...visible, channel, authorUserId:{ $ne:new mongoose.Types.ObjectId(user) } } },
        { $sort:{ _id:-1 } },
        { $group:{ _id:{ $cond:[{ $in:[{ $ifNull:['$channel', ''] }, legacyRoom] }, 'team-work', '$channel'] }, message:{ $first:'$_id' } } },
      ]),
      RoomRead.find({ userId:session.userId, room:{ $in:rooms } }).select('room lastRead').lean(),
    ]);
    const seen = new Map(states.map(row => [row.room, String(row.lastRead)]));
    const unread = latest.filter(row => !seen.has(row._id) || String(row.message) > seen.get(row._id));
    return NextResponse.json({ success:true, data:unread.map(row => ({ room:row._id, href:workspaceRoomPath(row._id) })) }, { headers });
  } catch {
    return fail('Room activity is unavailable.', 503);
  }
}

export const GET = request => roomReads(request, false);
export const PATCH = request => roomReads(request, true);
