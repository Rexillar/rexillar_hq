import { projectScope } from '@/lib/project-reads';
import OrganizationProject from '@/models/OrganizationProject';
import { projectRepositoryFilter } from '@/lib/repository-reads';
import WorkspaceMember from '@/models/WorkspaceMember';
import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { WorkspaceAccessError, memberFor, REXILLAR_ORG } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import OrganizationTask from '@/models/OrganizationTask';

const statuses = new Set(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE', 'CANCELLED']);
const priorities = new Set(['URGENT', 'HIGH', 'MEDIUM', 'LOW']);
export async function PATCH(request, { params }) {
  const { session, response } = await requireSession(request); if (response) return response;
  if (!mongoose.isValidObjectId(params.id)) return NextResponse.json({ success: false, error: 'Task not found.' }, { status: 404 });
  try {
    await dbConnect();
    const member = await memberFor(session);
    const body = await request.json().catch(() => null);
    const invalid = error => NextResponse.json({ success: false, error }, { status: 400 });
    if (!body || typeof body !== 'object') return invalid('Invalid task update.');
    const update = {};
    if (typeof body.title === 'string' && body.title.trim() && body.title.trim().length <= 240) update.title = body.title.trim();
    if (typeof body.description === 'string' && body.description.length <= 8000) update.description = body.description.trim();
    if (statuses.has(body.status)) {
      update.status = body.status;
      if (body.status === 'BLOCKED') {
        const reason = typeof body.blockedReason === 'string' ? body.blockedReason.trim() : '';
        if (!reason || reason.length > 500) return invalid('Provide a blocked reason (1–500 characters).');
        update.blockedReason = reason;
      } else {
        update.blockedReason = '';
      }
    }
    if (priorities.has(body.priority)) update.priority = body.priority;
    const filter = { _id: params.id, organization: REXILLAR_ORG };
    if (!['ADMIN','MAINTAINER'].includes(member.role)) {
      const keys = Object.keys(body);
      const onlyStatusFields = keys.length > 0 && keys.every(k => k === 'status' || k === 'blockedReason');
      if (!['CONTRIBUTOR','MENTOR'].includes(member.role) || !onlyStatusFields || !statuses.has(body.status)) {
        return NextResponse.json({ success: false, error: 'Only the status of assigned work can be edited.' }, { status: 403 });
      }
      filter.ownerUserId = session.userId;
    }
    const allowed = (await projectScope(session, REXILLAR_ORG)).repositories;
    const visibleProjects = await OrganizationProject.distinct('_id', { organization: REXILLAR_ORG, ...projectRepositoryFilter(allowed) });
    filter.projectId = { $in: visibleProjects };
    if ('updatedAt' in body || 'ownerGithubLogin' in body) {
      if (typeof body.updatedAt !== 'string' || !Number.isFinite(Date.parse(body.updatedAt))) {
        return invalid('Reload the task before saving.');
      }
      filter.updatedAt = new Date(body.updatedAt);
    }
    if ('ownerGithubLogin' in body) {
      if (typeof body.ownerGithubLogin !== 'string') return invalid('Invalid owner.');
      const login = body.ownerGithubLogin.trim().replace(/^@/, '').toLowerCase();
      if (!login && body.ownerGithubLogin.trim()) return invalid('Invalid owner.');
      if (login) {
        const matches = await WorkspaceMember.find({
          githubLogin: login, admissionStatus: 'ADMITTED',
          role: { $in: ['ADMIN', 'MAINTAINER', 'MENTOR', 'CONTRIBUTOR'] },
        }).select('userId').limit(2).lean();
        if (matches.length !== 1) return invalid('Enter a unique admitted contributor or maintainer login.');
        update.ownerUserId = matches[0].userId;
      } else {
        update.ownerUserId = null;
      }
      update.ownerGithubLogin = login;
    }
    if (!Object.keys(update).length) return invalid('No valid changes.');
    const task = await OrganizationTask.findOneAndUpdate(filter, { $set: update }, { new: true, runValidators: true });
    if (!task && filter.updatedAt) return NextResponse.json({ success: false, error: 'Task changed or removed. Refresh and retry.' }, { status: 409 });
    if (!task) return NextResponse.json({ success: false, error: 'Task not found.' }, { status: 404 });
    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    if (error instanceof WorkspaceAccessError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    return NextResponse.json({ success: false, error: 'Could not update task.' }, { status: error.status || 500 });
  }
}