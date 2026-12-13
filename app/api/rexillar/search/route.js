import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { projectScope } from '@/lib/project-reads';
import { projectRepositoryFilter } from '@/lib/repository-reads';
import { getActiveOrg } from '@/lib/rexillar';
import { workspacePolicy } from '@/lib/workspace-policy';
import { readableWorkspaceRooms, workspaceRoomPath } from '@/lib/workspace-rooms';
import WorkspaceMember from '@/models/WorkspaceMember';
import TeamMessage from '@/models/TeamMessage';
import OrganizationProject from '@/models/OrganizationProject';
import OrganizationTask from '@/models/OrganizationTask';
import OrganizationDocument from '@/models/OrganizationDocument';

export const dynamic = 'force-dynamic';

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim().slice(0, 120);
    if (!q) {
      return NextResponse.json({ success: true, data: { messages: [], tasks: [], documents: [] } });
    }

    await dbConnect();
    const user = String(session.userId);
    const member = await WorkspaceMember.findOne({ userId: session.userId }).select('role admissionStatus').lean();
    if (member?.admissionStatus === 'REVOKED') {
      return NextResponse.json({ success: false, error: 'Access revoked.' }, { status: 403 });
    }

    const policy = workspacePolicy(session, member);
    const allowedChannels = readableWorkspaceRooms(policy);

    const requestedChannel = String(searchParams.get('channel') || '').trim().toLowerCase();
    if (requestedChannel && !allowedChannels.includes(requestedChannel)) {
      return NextResponse.json({ success: true, data: { messages: [], tasks: [], documents: [] } });
    }

    const pattern = new RegExp(escapeRegex(q), 'i');
    const messageFilter = {
      channel: requestedChannel ? requestedChannel : { $in: allowedChannels },
      deletedAt: null,
      hiddenFor: { $ne: user },
      body: pattern,
    };

    const author = String(searchParams.get('author') || '').trim().replace(/^@/, '').toLowerCase();
    if (author) messageFilter.authorGithubLogin = author;

    const from = searchParams.get('from');
    const to = searchParams.get('to');
    if (from || to) {
      const range = {};
      if (from && Number.isFinite(Date.parse(from))) range.$gte = new Date(from);
      if (to && Number.isFinite(Date.parse(to))) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
          range.$lt = new Date(Date.parse(to) + 86400000);
        } else {
          range.$lte = new Date(to);
        }
      }
      if (Object.keys(range).length) messageFilter.createdAt = range;
    }

    const messagesPromise = TeamMessage.find(messageFilter)
      .select('_id channel parentId body authorName authorGithubLogin createdAt')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    let tasksPromise = Promise.resolve([]);
    let docsPromise = Promise.resolve([]);

    if (policy.admitted && !requestedChannel) {
      const organization = await getActiveOrg();
      const { repositories } = await projectScope(session, organization);
      const visibleProjects = await OrganizationProject.distinct('_id', {
        organization,
        ...projectRepositoryFilter(repositories),
      });

      const taskFilter = {
        organization,
        projectId: { $in: visibleProjects },
        $or: [{ title: pattern }, { description: pattern }],
      };
      if (author) taskFilter.ownerGithubLogin = author;
      if (messageFilter.createdAt) taskFilter.updatedAt = messageFilter.createdAt;

      tasksPromise = OrganizationTask.find(taskFilter)
        .select('_id projectId title status priority ownerGithubLogin updatedAt')
        .sort({ updatedAt: -1 })
        .limit(15)
        .lean();

      const documentFilter = {
        organization,
        $and: [
          { $or: [
            { sourceRepository: { $in: repositories } },
            { authorUserId: { $ne: null }, sourceRepository: { $in: ['', null] } },
          ] },
          { $or: [{ title: pattern }, { content: pattern }] },
        ],
      };
      if (author) documentFilter.authorGithubLogin = author;
      if (messageFilter.createdAt) documentFilter.updatedAt = messageFilter.createdAt;
      docsPromise = OrganizationDocument.find(documentFilter)
        .select('_id title slug category updatedAt')
        .sort({ updatedAt: -1 })
        .limit(15)
        .lean();
    }

    const [messages, tasks, documents] = await Promise.all([messagesPromise, tasksPromise, docsPromise]);
    const parents = messages.flatMap(message => message.parentId ? [message.parentId] : []);
    const visibleParents = parents.length ? await TeamMessage.find({
      _id: { $in: parents },
      channel: messageFilter.channel,
      parentId: null,
      hiddenFor: messageFilter.hiddenFor,
    }).select('_id channel').lean() : [];
    const parentRooms = new Map(visibleParents.map(parent => [String(parent._id), parent.channel]));

    return NextResponse.json({
      success: true,
      data: {
        messages: messages.filter(m => !m.parentId || parentRooms.get(String(m.parentId)) === m.channel).map(m => ({
          id: String(m._id),
          channel: m.channel,
          body: m.body.slice(0, 160),
          author: m.authorGithubLogin || m.authorName,
          createdAt: m.createdAt,
          href: workspaceRoomPath(m.channel) + `?thread=${m.parentId || m._id}` +
            (m.parentId ? `&reply=${m._id}` : ''),
        })),
        tasks: tasks.map(t => ({
          id: String(t._id),
          projectId: String(t.projectId),
          title: t.title,
          status: t.status,
          priority: t.priority,
          owner: t.ownerGithubLogin,
          href: `/hq/projects/${t.projectId}/board#task-${t._id}`,
        })),
        documents: documents.map(d => ({
          id: String(d._id),
          title: d.title,
          category: d.category,
          href: `/hq/knowledge?doc=${d._id}`,
        })),
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Workspace search is unavailable.' }, { status: error.status || 500 });
  }
}
