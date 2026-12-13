import { handles, resolveMentions } from '@/lib/mentions';
import { createHash } from 'node:crypto';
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
const channels = new Set(['reviews', 'team-work', 'triage', 'release', 'maintainers', 'contributors']);
const fail = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

async function access(session, channel) {
  if (channel === 'reviews') {
    // Public discussion never triggers admission or GitHub membership checks.
    const member = await WorkspaceMember.findOne({ userId: session.userId }).select('role admissionStatus').lean();
    if (member?.admissionStatus === 'REVOKED') return fail('Access revoked.', 403);
    return { writable: member?.role !== 'VIEWER', admitted: member?.admissionStatus === 'ADMITTED', moderate: member?.admissionStatus === 'ADMITTED' && ['ADMIN','MAINTAINER'].includes(member.role) };
  }
  const member = await memberFor(session);
  if (channel === 'maintainers' && !['ADMIN', 'MAINTAINER'].includes(member.role)) return fail('Maintainer access required.', 403);
  return { writable: ['ADMIN', 'MAINTAINER'].includes(member.role), admitted: true, moderate: ['ADMIN','MAINTAINER'].includes(member.role) };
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

async function preview(link) {
  if (link?.kind !== 'commit') return undefined;
  const path = '/repos/Rexillar/' + link.repo;
  try {
    const options = { redirect: 'error', signal: AbortSignal.timeout(5000) };
    const repo = await github(path, options);
    if (repo.private !== false || repo.visibility !== 'public' || repo.owner?.login?.toLowerCase() !== 'rexillar') return;
    const detail = await github(path + '/commits/' + link.id, options);
    if (detail.sha.startsWith(link.id)) return commitSummary(detail);
  } catch { /* Keep the link usable during GitHub outages. */ }
}

function present(row, user, permission) {
  const mine = String(row.authorUserId) === user;
  row.canEdit = !row.deletedAt && permission.writable && mine;
  row.canRemove = !row.deletedAt && Boolean(row.canEdit || permission.moderate);
  row.mentioned = Boolean(row.mentionRecipients?.includes(user));
  for (const key of ['mentionRecipients','authorUserId','hiddenFor','removedBy']) delete row[key];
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
        $unset: { insight:1, mentionTags:1, mentionRecipients:1, editedAt:1 },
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
    if (!posting && input.mentions === '1') {
      if (!canMention) return fail('Member access required.',403);
      const members = await directory();
      const logins = members.map(m => m.githubLogin.toLowerCase()).filter(name => name !== 'mentor');
      const mentors = members.filter(m => m.isMentor ?? (m.role === 'MENTOR')).length;
      return NextResponse.json({success:true, logins:[...new Set(logins)].sort(), mentors}, {headers:{'Cache-Control':'private, no-store'}});
    }
    if (!posting) {
      const parent = root ? await TeamMessage.findOne(root).select('+mentionRecipients').lean() : null;
      if (root && !parent) return fail('Thread not found.',404);
      const rows = await TeamMessage.find({ ...visible, parentId }).select('+mentionRecipients').sort({ createdAt: -1 }).limit(100).lean();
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
      return NextResponse.json({ success: true, writable: permission.writable, canMention, parent: parent && present(parent,user,permission), data: rows.reverse() });
    }
    if (!permission.writable) return fail('Viewers have read-only access.', 403);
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
    const key = String(session.userId);
    if (!await reserve(key, 4000)) return fail('Wait four seconds between messages.', 429);
    const hash = createHash('sha256').update(JSON.stringify([key, channel, parentId, body.toLowerCase(), githubUrl])).digest('hex');
    if (!await reserve(hash, 60000)) return fail('That message was already sent recently.', 429);
    const message = await TeamMessage.create({
      ...mentions, channel, parentId, body, githubUrl, insight: await preview(link),
      authorUserId: session.userId, authorName: (session.name || session.githubLogin || 'Contributor').slice(0, 120),
      authorGithubLogin: session.githubLogin || '',
    });
    return NextResponse.json({ success: true, data: { _id: message._id } });
  } catch (error) {
    return error.status === 403 ? fail('Workspace membership required for this room.', 403) : fail('Chat unavailable. Try again.', 500);
  }
}

export const GET = request => handle(request, 'GET');
export const POST = request => handle(request, 'POST');
export const PATCH = request => handle(request, 'PATCH');
export const DELETE = request => handle(request, 'DELETE');
