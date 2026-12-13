import { projectScope } from '@/lib/project-reads';
import { projectRepositoryFilter } from '@/lib/repository-reads';
import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { memberFor, REXILLAR_ORG } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import OrganizationProject from '@/models/OrganizationProject';
import WorkspaceMember from '@/models/WorkspaceMember';
import OrganizationTask from '@/models/OrganizationTask';

const statuses = new Set(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE', 'CANCELLED']);
const priorities = new Set(['URGENT', 'HIGH', 'MEDIUM', 'LOW']);
const validId = value => mongoose.isValidObjectId(value);
const validGitHubUrl = value => !value || /^https:\/\/github\.com\/Rexillar\//i.test(value);

async function projectFor(id, session) {
  const allowed = (await projectScope(session, REXILLAR_ORG)).repositories;
  return OrganizationProject.findOne({ _id: id, organization: REXILLAR_ORG, ...projectRepositoryFilter(allowed) }).lean();
}

export async function GET(request, { params }) {
  const { session, response } = await requireSession(request); if (response) return response;
  if (!validId(params.id)) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
  try { await dbConnect(); const [member, project] = await Promise.all([memberFor(session), projectFor(params.id, session)]); if (!project) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 }); const tasks = await OrganizationTask.find({ organization: REXILLAR_ORG, projectId: params.id }).sort({ status: 1, priority: 1, updatedAt: -1 }).lean(); return NextResponse.json({ success: true, data: tasks, member: { role: member.role, githubLogin: member.githubLogin } }); } catch (error) { return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 }); }
}

export async function POST(request, { params }) {
  const { session, response } = await requireSession(request); if (response) return response;
  if (!validId(params.id)) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
  try { await dbConnect(); const member = await memberFor(session);
    if (!['ADMIN', 'MAINTAINER', 'MENTOR'].includes(member.role)) return NextResponse.json({ success: false, error: 'Task assignment permission required.' }, { status: 403 }); const project = await projectFor(params.id, session); if (!project) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 }); const body = await request.json(); const title = String(body.title || '').trim(); const linkedGitHubUrl = String(body.linkedGitHubUrl || '').trim(); if (!title || title.length > 240) return NextResponse.json({ success: false, error: 'Provide a task title of 240 characters or fewer.' }, { status: 400 }); if (!validGitHubUrl(linkedGitHubUrl)) return NextResponse.json({ success: false, error: 'Link only Rexillar GitHub issues or pull requests.' }, { status: 400 }); const login = String(body.assignee || '').trim().toLowerCase().replace(/^@/, '');
    const status = statuses.has(body.status) ? body.status : 'TODO';
    const blockedReason = typeof body.blockedReason === 'string' ? body.blockedReason.trim() : '';
    if (status === 'BLOCKED' && (!blockedReason || blockedReason.length > 500)) {
      return NextResponse.json({ success: false, error: 'Provide a blocked reason (1–500 characters).' }, { status: 400 });
    }
    const sourceMessageId = body.sourceMessageId && validId(body.sourceMessageId) ? body.sourceMessageId : null;
    if (body.sourceMessageId && !sourceMessageId) {
      return NextResponse.json({ success: false, error: 'Invalid source message ID.' }, { status: 400 });
    }
    const owner = login ? await WorkspaceMember.findOne({ githubLogin: login, admissionStatus: 'ADMITTED', role: { $ne: 'VIEWER' } }) : member;
    if (!owner) return NextResponse.json({ success: false, error: 'Choose an admitted contributor.' }, { status: 400 });
    const task = await OrganizationTask.create({ organization: REXILLAR_ORG, projectId: project._id, title, description: String(body.description || '').trim(), status, blockedReason: status === 'BLOCKED' ? blockedReason : '', priority: priorities.has(body.priority) ? body.priority : 'MEDIUM', ownerUserId: owner.userId, ownerGithubLogin: owner.githubLogin || '', linkedGitHubUrl, sourceMessageId, dueDate: body.dueDate ? new Date(body.dueDate) : null }); return NextResponse.json({ success: true, data: task }, { status: 201 }); } catch (error) { return NextResponse.json({ success: false, error: error.message }, { status: 500 }); }
}
