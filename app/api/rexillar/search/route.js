import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { projectScope } from '@/lib/project-reads';
import { projectRepositoryFilter } from '@/lib/repository-reads';
import { REXILLAR_ORG } from '@/lib/rexillar';
import WorkspaceMember from '@/models/WorkspaceMember';
import TeamMessage from '@/models/TeamMessage';
import OrganizationProject from '@/models/OrganizationProject';
import OrganizationTask from '@/models/OrganizationTask';
import OrganizationDocument from '@/models/OrganizationDocument';

export const dynamic = 'force-dynamic';

const publicChannels = ['reviews'];
const memberChannels = ['reviews', 'team-work', 'triage', 'release', 'contributors', 'announcements', 'welcome'];
const managerChannels = [...memberChannels, 'maintainers'];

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

    const admitted = member?.admissionStatus === 'ADMITTED';
    const isManager = admitted && ['ADMIN', 'MAINTAINER'].includes(member?.role);
    const allowedChannels = isManager ? managerChannels : admitted ? memberChannels : publicChannels;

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
      if (to && Number.isFinite(Date.parse(to))) range.$lte = new Date(to);
      if (Object.keys(range).length) messageFilter.createdAt = range;
    }

    const messagesPromise = TeamMessage.find(messageFilter)
      .select('_id channel parentId body authorName authorGithubLogin createdAt')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    let tasksPromise = Promise.resolve([]);
    let docsPromise = Promise.resolve([]);

    if (admitted && !requestedChannel) {
      const { repositories } = await projectScope(session, REXILLAR_ORG);
      const visibleProjects = await OrganizationProject.distinct('_id', {
        organization: REXILLAR_ORG,
        ...projectRepositoryFilter(repositories),
      });

      const taskFilter = {
        organization: REXILLAR_ORG,
        projectId: { $in: visibleProjects },
        $or: [{ title: pattern }, { description: pattern }],
      };
      if (author) taskFilter.ownerGithubLogin = author;

      tasksPromise = OrganizationTask.find(taskFilter)
        .select('_id projectId title status priority ownerGithubLogin updatedAt')
        .sort({ updatedAt: -1 })
        .limit(15)
        .lean();

      docsPromise = OrganizationDocument.find({
        organization: REXILLAR_ORG,
        $or: [{ title: pattern }, { content: pattern }],
      })
        .select('_id title slug category updatedAt')
        .sort({ updatedAt: -1 })
        .limit(15)
        .lean();
    }

    const [messages, tasks, documents] = await Promise.all([messagesPromise, tasksPromise, docsPromise]);

    return NextResponse.json({
      success: true,
      data: {
        messages: messages.map(m => ({
          id: String(m._id),
          channel: m.channel,
          body: m.body.slice(0, 160),
          author: m.authorGithubLogin || m.authorName,
          createdAt: m.createdAt,
          href: (m.channel === 'team-work' ? '/team' : `/hq/room/${m.channel}`) + `?thread=${m.parentId || m._id}`,
        })),
        tasks: tasks.map(t => ({
          id: String(t._id),
          projectId: String(t.projectId),
          title: t.title,
          status: t.status,
          priority: t.priority,
          owner: t.ownerGithubLogin,
          href: `/hq/projects/${t.projectId}/board`,
        })),
        documents: documents.map(d => ({
          id: String(d._id),
          title: d.title,
          category: d.category,
          href: `/hq/knowledge`,
        })),
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message || 'Search failed.' }, { status: error.status || 500 });
  }
}
