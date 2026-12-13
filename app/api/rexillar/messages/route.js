import { roomEvents } from '@/lib/room-events';
import { workspacePolicy } from '@/lib/workspace-policy';
import { workspaceRooms } from '@/lib/workspace-rooms';
import { handles, resolveMentions } from '@/lib/mentions';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { github, memberFor } from '@/lib/rexillar';
import { reviewLink, commitSummary } from '@/lib/review-link';
import TeamMessage from '@/models/TeamMessage';
import WorkspaceMember from '@/models/WorkspaceMember';
import ChatThrottle from '@/models/ChatThrottle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const channels = new Set(workspaceRooms);
const fail = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

async function access(session, channel) {
  if (channel === 'reviews') {
    // Public discussion never triggers admission or GitHub membership checks.
    const member = await WorkspaceMember.findOne({ userId: session.userId }).select('role admissionStatus').lean();
    if (member?.admissionStatus === 'REVOKED') return fail('Access revoked.', 403);
    const policy = workspacePolicy(session, member);
    return { writable:policy.reviewWrite, admitted:policy.admitted, moderate:policy.canManage };
  }
  const member = await memberFor(session);
  const isManager = ['ADMIN', 'MAINTAINER'].includes(member.role);
  if (channel === 'maintainers' && !isManager) return fail('Maintainer access required.', 403);
  const writable = channel === 'announcements' ? isManager : member.role !== 'VIEWER';
  return { writable, admitted: true, moderate: isManager };
}

async function reserve(key, duration) {
  try {
    await ChatThrottle.findOneAndUpdate(
      { _id: key, until: { $lte: new Date() } },
      { $set: { until: new Date(Date.now() + duration) } }, { upsert: true },
    );
    return true;
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
}

async function preview(link, requireChange) {
  const path = '/repos/Rexillar/' + link.repo;
  const options = { redirect:'error', cache:'no-store', signal:AbortSignal.timeout(5000) };
  const repo = await github(path, options).catch(() => null);
  if (repo?.private !== false || repo.visibility !== 'public' || repo.owner?.login?.toLowerCase() !== 'rexillar') return {public:false};
  if (link.kind === 'commit') {
    try {
      const detail = await github(path + '/commits/' + link.id, options);
      if (detail.sha.startsWith(link.id)) return { public:true, verified:true, insight:commitSummary(detail) };
    } catch { /* A confirmed public link remains useful without a summary. */ }
  }
  if (requireChange && link.kind === 'pull') {
    const pull = await github(path + '/pulls/' + link.id, options).catch(() => null);
    return {public:true, verified:String(pull?.number) === link.id};
  }
  return {public:true};
}

function presentReactions(reactions, user) {
  if (!Array.isArray(reactions) || !reactions.length) return undefined;
  const list = reactions
    .filter(item => item?.emoji && Array.isArray(item.userIds) && item.userIds.length > 0)
    .map(item => ({ emoji: item.emoji, count: item.userIds.length, reacted: item.userIds.includes(user) }));
  return list.length ? list : undefined;
}

function present(row, user, permission) {
  const mine = String(row.authorUserId) === user;
  if (row.reviewState) {
    row.canResolve = permission.writable && (mine || (permission.admitted && String(row.reviewerId) === user));
  }
  delete row.reviewerId;
  row.canEdit = !row.deletedAt && permission.writable && mine;
  row.canRemove = !row.deletedAt && Boolean(row.canEdit || permission.moderate);
  row.mentioned = Boolean(row.mentionRecipients?.includes(user));
  if (row.followedBy?.includes(user)) row.following = true;
  if (row.unfollowedBy?.includes(user)) row.following = false;
  const reactions = presentReactions(row.reactions, user);
  if (reactions) row.reactions = reactions;
  else delete row.reactions;
  for (const key of ['mentionRecipients','authorUserId','hiddenFor','removedBy','followedBy','unfollowedBy']) delete row[key];
  return row;
}

async function handle(request, method) {
  const posting = method !== 'GET';
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    const input = posting ? await request.json().catch(() => null) : Object.fromEntries(new URL(request.url).searchParams);
    if (!input) return fail('Invalid message.');
    const { channel = 'team-work', parentId = null } = input;
    if (!channels.has(channel)) return fail('Unknown room.');
    if (parentId !== null && (typeof parentId !== 'string' || !/^[a-f0-9]{24}$/i.test(parentId))) return fail('Invalid thread.');
    await dbConnect();
    const permission = await access(session, channel);
    if (permission instanceof Response) return permission;
    const scope = channel === 'team-work' ? { $or: [{ channel }, { channel: { $exists: false } }, { channel: '' }] } : { channel };
    const user = String(session.userId);
    const visible = { ...scope, hiddenFor: { $ne: user } };
    const root = parentId && { ...visible, _id: parentId, parentId: null };
    if (root && posting && !await TeamMessage.exists(root)) return fail('Thread not found.', 404);
    const changing = method === 'PATCH' || method === 'DELETE';
    if (changing && (typeof input.id !== 'string' || !/^[a-f0-9]{24}$/i.test(input.id))) return fail('Invalid message ID.');
    const target = { ...visible, _id: input.id, parentId };
    if (method === 'DELETE') {
      if (!['me','everyone'].includes(input.scope)) return fail('Choose who to delete for.');
      const personal = input.scope === 'me';
      if (!personal && !permission.writable) return fail('Read-only room.',403);
      if (!personal) {
        target.deletedAt = null;
        if (!permission.moderate) target.authorUserId = session.userId;
      }
      const update = personal ? { $addToSet: { hiddenFor:user } } : {
        $set: { deletedAt:new Date(), removedBy:session.userId, body:'Message deleted', githubUrl:'' },
        $unset: { insight:1, mentionTags:1, mentionRecipients:1, editedAt:1, reviewerId:1, reviewerLogin:1, reviewState:1, resolvedAt:1, reactions:1 },
      };
      const previous = await TeamMessage.findOneAndUpdate(target,update);
      if (!previous) return fail('Message unavailable or already removed.',404);
      return NextResponse.json({success:true});
    }
    const canMention = permission.admitted && permission.writable;
    const directory = () => WorkspaceMember.find({
      admissionStatus:'ADMITTED', githubLogin:{ $ne:'' },
      ...(channel === 'maintainers' ? {role:{$in:['ADMIN','MAINTAINER']}} : {}),
    }).select('githubLogin userId role isMentor').lean();
    if (!posting && input.watch === '1') return roomEvents(TeamMessage, channel, request.signal);
    if (!posting && input.recent === '1' && channel === 'reviews') {
      const changed = await TeamMessage.aggregate([
        { $match:{ ...visible, deletedAt:null } },
        { $sort:{createdAt:-1} }, { $limit:500 },
        { $group:{_id:{ $ifNull:['$parentId','$_id'] }, activity:{ $max:'$createdAt' }} },
        { $sort:{activity:-1} }, { $limit:20 },
      ]);
      const ids = changed.map(item=>item._id);
      const roots = await TeamMessage.find({...visible, parentId:null,deletedAt:null,_id:{$in:ids}}).lean();
      const byId = new Map(roots.map(row=>[String(row._id),row]));
      const data=ids.map(id=>byId.get(String(id))).filter(Boolean).slice(0,5);
      const counts=await TeamMessage.aggregate([
        {$match:{...visible,deletedAt:null,parentId:{$in:data.map(row=>row._id)}}},
        {$group:{_id:'$parentId',count:{$sum:1}}},
      ]);
      for(const row of data) {
        present(row,user,permission);
        row.replies=counts.find(c=>String(c._id)===String(row._id))?.count || 0;
      }
      return NextResponse.json({success:true,writable:permission.writable,data:data.reverse()});
    }
    if (!posting && input.mentions === '1') {
      if (!canMention) return fail('Member access required.',403);
      const members = await directory();
      const logins = members.map(m => m.githubLogin.toLowerCase()).filter(name => name !== 'mentor');
      const mentors = members.filter(m => m.isMentor ?? (m.role === 'MENTOR')).length;
      return NextResponse.json({success:true, logins:[...new Set(logins)].sort(), mentors, reviewers:members.filter(m=>m.role !== 'VIEWER').map(m=>m.githubLogin).sort()}, {headers:{'Cache-Control':'private, no-store'}});
    }
    if (!posting) {
      const parent = root ? await TeamMessage.findOne(root).select('+mentionRecipients +followedBy +unfollowedBy').lean() : null;
      if (root && !parent) return fail('Thread not found.',404);
      if (input.before && !/^[a-f0-9]{24}$/i.test(input.before)) return fail('Invalid cursor.');
      let target;
      if (parentId && input.reply && /^[a-f0-9]{24}$/i.test(input.reply)) {
        const row=await TeamMessage.findOne({...visible,parentId,_id:input.reply,deletedAt:null}).select('+mentionRecipients').lean();
        if (row) target=present(row,user,permission);
      }
      const history = input.before ? { _id:{ $lt:input.before } } : {};
      const limit = input.before ? 50 : 100;
      const rows = await TeamMessage.find({ ...visible, parentId, ...history }).select('+mentionRecipients').sort({ _id:-1 }).limit(limit).lean();
      for (const row of rows) present(row,user,permission);
      if (!parentId && rows.length) {
        const counts = await TeamMessage.aggregate([
          { $match: { ...visible, parentId: { $in: rows.map(row => row._id) } } },
          { $group: { _id: '$parentId', count: { $sum: 1 }, tagged: { $max: { $in: [String(session.userId), { $ifNull: ['$mentionRecipients', []] }] } } } },
        ]);
        const byId = new Map(counts.map(item => [String(item._id), item]));
        for (const row of rows) {
          const thread = byId.get(String(row._id));
          row.replies = thread?.count || 0;
          row.mentionedInThread = Boolean(thread?.tagged);
        }
      }
      if (parent && !parent.deletedAt && !parent.followedBy?.includes(user) && !parent.unfollowedBy?.includes(user)) {
        parent.following = String(parent.authorUserId) === user || Boolean(await TeamMessage.exists({ ...visible, parentId, authorUserId:session.userId, deletedAt:null }));
      }
      return NextResponse.json({ success: true, target, stream:true, account:session.githubLogin || user, more:rows.length === limit, writable: permission.writable, canMention, parent: parent && present(parent,user,permission), data: rows.reverse() });
    }
    if (method === 'PATCH' && input.following !== undefined) {
      if (parentId || typeof input.following !== 'boolean') return fail('Choose a thread to follow.');
      const add = input.following ? 'followedBy' : 'unfollowedBy';
      const remove = input.following ? 'unfollowedBy' : 'followedBy';
      const thread = await TeamMessage.findOneAndUpdate({ ...target, deletedAt:null }, {
        $addToSet:{ [add]:user }, $pull:{ [remove]:user },
      }, { timestamps:false });
      return thread ? NextResponse.json({ success:true, following:input.following }) : fail('Thread unavailable.',404);
    }
    if (!permission.writable) return fail('Viewers have read-only access.', 403);
    if (method === 'PATCH' && input.reviewState !== undefined) {
      if (channel !== 'reviews' || parentId || !['OPEN','RESOLVED'].includes(input.reviewState)) return fail('Invalid review change.');
      const allowed = [{authorUserId:session.userId}];
      if (permission.admitted) allowed.push({reviewerId:session.userId});
      const resolve = input.reviewState === 'RESOLVED';
      const updated = await TeamMessage.findOneAndUpdate({
        ...target, deletedAt:null, reviewState:resolve ? 'OPEN' : 'RESOLVED', $or:allowed,
      }, { $set: { reviewState:input.reviewState, resolvedAt:resolve ? new Date() : null } });
      if (!updated) return fail('Review unavailable or already updated.',409);
      return NextResponse.json({success:true});
    }
    if (method === 'PATCH' && input.reaction !== undefined) {
      const emoji = typeof input.reaction === 'string' ? input.reaction.trim() : '';
      if (!emoji || emoji.length > 16 || !/\p{Emoji_Presentation}|\uFE0F/u.test(emoji)) return fail('Provide a valid reaction.');
      const scope = { ...target, deletedAt: null };
      for (let attempt = 0; attempt < 4; attempt++) {
        const message = await TeamMessage.findOne(scope);
        if (!message) return fail('Message unavailable.', 404);
        const list = (message.reactions || []).map(r => ({ emoji: r.emoji, userIds: [...r.userIds] }));
        const existing = list.find(r => r.emoji === emoji);
        if (existing) {
          existing.userIds = existing.userIds.includes(user) ? existing.userIds.filter(id => id !== user) : [...existing.userIds, user];
        } else {
          if (list.length >= 20) return fail('This message already has 20 different reactions.');
          list.push({ emoji, userIds: [user] });
        }
        const next = list.filter(r => r.userIds.length > 0);
        const updated = await TeamMessage.findOneAndUpdate(
          { ...scope, __v: message.__v ?? null },
          { $set: { reactions: next }, $inc: { __v: 1 } },
        );
        if (updated) return NextResponse.json({ success: true, reactions: presentReactions(next, user) || [] });
      }
      return fail('Reactions changed. Try again.', 409);
    }
    const body = typeof input.body === 'string' ? input.body.trim() : '';
    if (!body || body.length > 4000) return fail('Write between 1 and 4,000 characters.');
    const link = reviewLink(input.githubUrl);
    if (input.githubUrl && !link) return fail('Use repo@sha or a Rexillar commit, issue or pull request URL.');
    const githubUrl = link?.url || '';
    const tags = handles(body);
    if (tags.includes('mentor') && !canMention) return fail('Only admitted members can tag mentors.',403);
    if (canMention && tags.length > 5) return fail('Mention up to five handles per message.');
    const mentions = canMention && tags.length ? resolveMentions(tags, await directory()) : {};
    if (tags.includes('mentor') && !mentions.mentionTags.includes('mentor')) return fail('No mentors are assigned in this room. Ask an owner to mark a mentor in Members.');
    if (method === 'PATCH') {
      if (input.editedAt !== null && (typeof input.editedAt !== 'string' || !Number.isFinite(Date.parse(input.editedAt)))) return fail('Reload the latest message.');
      const updated = await TeamMessage.findOneAndUpdate({
        ...target, authorUserId:session.userId, deletedAt:null, editedAt:input.editedAt,
      }, { $set: { body, editedAt:new Date(), mentionTags:mentions.mentionTags || [], mentionRecipients:mentions.mentionRecipients || [] } }, {runValidators:true});
      if (!updated) return fail('Message changed or unavailable. Refresh before editing.',409);
      return NextResponse.json({success:true});
    }
    const wantsReview = input.review === true && channel === 'reviews' && !parentId;
    let reviewer;
    if (input.reviewer) {
      if (!wantsReview || !canMention || typeof input.reviewer !== 'string') return fail('Team access required to assign a reviewer.',403);
      reviewer = (await directory()).find(m => m.githubLogin?.toLowerCase() === input.reviewer.toLowerCase() && m.role !== 'VIEWER');
      if (!reviewer) return fail('Choose a current contributor or ask the room.');
    }
    if (wantsReview && (!link || link.kind === 'issues')) return fail('Attach a public commit or pull request.');
    const key = String(session.userId);
    const requestId = input.clientId;
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(requestId))) return fail('Invalid send ID.');
    const sendKey = requestId ? key + ':' + requestId : undefined;
    const receipt = async () => {
      const existing = await TeamMessage.findOne({ sendKey, authorUserId:session.userId }).select('_id').lean();
      return existing && NextResponse.json({success:true,data:{_id:existing._id},replayed:true});
    };
    if (sendKey) {
      const replay = await receipt();
      if (replay) return replay;
    }
    // Share the same atomic rate limit across rooms, devices, and clients without a send ID.
    let accepted = false;
    for (let n=0; n<10 && !accepted; n++) accepted = await reserve('send:' + key + ':' + n, 10000);
    if (!accepted) {
      const replay = sendKey && await receipt();
      return replay || fail('Too many messages. Retry in a few seconds.',429);
    }
    let insight;
    if (link) {
      const previewResult = await preview(link,wantsReview);
      if (!previewResult.public && channel === 'reviews') return fail('Public repository access could not be verified. Check the link and retry.', 422);
      if (wantsReview && !previewResult.verified) return fail('Change unavailable. Check the commit or pull request and retry.',422);
      insight = previewResult.insight;
    }
    try {
      const message = await TeamMessage.create({
        ...mentions, channel, parentId, body, githubUrl, insight, sendKey,
        ...(wantsReview ? { reviewState:'OPEN', reviewerId:reviewer?.userId, reviewerLogin:reviewer?.githubLogin } : {}),
        authorUserId: session.userId, authorName: (session.name || session.githubLogin || 'Contributor').slice(0, 120),
        authorGithubLogin: session.githubLogin || '',
      });
      return NextResponse.json({ success:true, data:{ _id:message._id } });
    } catch (error) {
      if (sendKey && error.code === 11000) {
        const replay = await receipt();
        if (replay) return replay;
      }
      throw error;
    }
  } catch (error) {
    return error.status === 403 ? fail('Workspace membership required for this room.', 403) : fail('Chat unavailable. Try again.', 500);
  }
}

export const GET = request => handle(request, 'GET');
export const POST = request => handle(request, 'POST');
export const PATCH = request => handle(request, 'PATCH');
export const DELETE = request => handle(request, 'DELETE');
