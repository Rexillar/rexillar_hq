import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { workspacePolicy } from '@/lib/workspace-policy';
import { readableWorkspaceRooms, workspaceRoomPath } from '@/lib/workspace-rooms';
import { readableRepositories, projectRepositoryFilter } from '@/lib/repository-reads';
import TeamMessage from '@/models/TeamMessage';
import WorkspaceMember from '@/models/WorkspaceMember';
import OrganizationTask from '@/models/OrganizationTask';
import OrganizationProject from '@/models/OrganizationProject';
import GitHubRecord from '@/models/GitHubRecord';
import InboxState from '@/models/InboxState';

export const dynamic = 'force-dynamic';
const fail = (error,status) => NextResponse.json({success:false,error},{status});

async function discussions(user, policy) {
  const scope = { channel:{ $in:readableWorkspaceRooms(policy) }, deletedAt:null, hiddenFor:{ $ne:user } };
  const own = await TeamMessage.distinct('_id', { ...scope, authorUserId:user, parentId:null });
  const involved = await TeamMessage.distinct('parentId', { ...scope, authorUserId:user, parentId:{ $ne:null } });
  const conditions = [{ parentId:{ $in:[...own,...involved] }, authorUserId:{ $ne:user } }];
  if (policy.admitted) conditions.push({mentionRecipients:user}, {channel:'reviews',reviewerId:user,reviewState:'OPEN'});
  const rows = await TeamMessage.find({ ...scope, $or:conditions }).select('+mentionRecipients').sort({ _id:-1 }).limit(200).lean();
  const roots = new Set((await TeamMessage.distinct('_id', {
    ...scope, parentId:null, _id:{ $in:rows.map(r=>r.parentId).filter(Boolean) },
  })).map(String));
  const items = [];
  for (const row of rows) {
    if (row.parentId && !roots.has(String(row.parentId))) continue;
    const assigned = policy.admitted && String(row.reviewerId) === user && row.reviewState === 'OPEN';
    if (row.reviewState === 'RESOLVED') continue;
    const tagged = policy.admitted && row.mentionRecipients?.includes(user);
    items.push({ id:'message-' + row._id, kind:assigned ? 'Reviews' : tagged ? 'Mentions' : 'Replies',
      title:row.body.slice(0,160), detail:row.authorName, updated:row.updatedAt || row.createdAt,
      href:workspaceRoomPath(row.channel || 'reviews') + '?thread=' + (row.parentId || row._id) + (row.parentId ? '&reply=' + row._id : '') });
  }
  return items;
}

async function assignedWork(session) {
  const repos = await readableRepositories(session,'Rexillar');
  const projects = await OrganizationProject.distinct('_id',{organization:'Rexillar', ...projectRepositoryFilter(repos)});
  const [tasks, records] = await Promise.all([
    OrganizationTask.find({ organization:'Rexillar', projectId:{ $in:projects }, ownerUserId:session.userId, status:{ $nin:['DONE','CANCELLED'] } })
      .select('title projectId updatedAt').sort({updatedAt:-1}).limit(100).lean(),
    session.githubLogin ? GitHubRecord.find({ org:'Rexillar',repository:{ $in:repos },state:'open',
      $or:[{assignees:session.githubLogin},{requestedReviewers:session.githubLogin}] })
      .select('title repository number url requestedReviewers updatedAtGitHub').sort({updatedAtGitHub:-1}).limit(100).lean() : [],
  ]);
  return [
    ...tasks.map(t => ({id:'task-'+t._id, kind:'Assigned', title:t.title,detail:'Project task',updated:t.updatedAt,href:'/hq/projects/'+t.projectId+'?task='+t._id})),
    ...records.map(r => ({id:'git-'+r._id, kind:r.requestedReviewers?.includes(session.githubLogin)?'Reviews':'Assigned',
      title:r.title, detail:r.repository+' #'+r.number, updated:r.updatedAtGitHub, href:r.url})),
  ];
}

async function inbox(request, changing) {
  const {session,response} = await requireSession(request);
  if (response) return response;
  await dbConnect();
  const user = String(session.userId);
  const member = await WorkspaceMember.findOne({userId:user}).select('role admissionStatus').lean();
  const policy = workspacePolicy(session,member);
  if (policy.status === 'REVOKED') return fail('Access revoked.',403);
  const input = changing ? await request.json().catch(()=>null) : null;
  if (changing && (typeof input?.id !== 'string' || !['read','unread','done'].includes(input.status))) return fail('Invalid Inbox status.',400);
  const compact = changing ? input.id.startsWith('message-') : new URL(request.url).searchParams.has('compact');
  let partial = false;
  const [messages, work, states] = await Promise.all([
    discussions(user, policy),
    policy.admitted && !compact ? assignedWork(session).catch(()=>{partial=true;return [];}) : [],
    changing ? [] : InboxState.find({userId:user}).lean(),
  ]);
  const items = [...messages,...work].sort((a,b)=>new Date(b.updated)-new Date(a.updated));
  if (changing) {
    if (!items.some(item=>item.id===input.id)) return fail('Item no longer available.',404);
    await InboxState.updateOne({_id:user+':'+input.id},{$set:{userId:user,item:input.id,status:input.status}},{upsert:true});
    return NextResponse.json({success:true});
  }
  const byItem = new Map(states.map(s=>[s.item,s]));
  for (const item of items) {
    const state = byItem.get(item.id);
    item.status = state && new Date(state.updatedAt) >= new Date(item.updated) ? state.status : 'unread';
  }
  return NextResponse.json({success:true,data:items,partial},{headers:{'Cache-Control':'private, no-store'}});
}

export const GET = request => inbox(request,false);
export const PATCH = request => inbox(request,true);
