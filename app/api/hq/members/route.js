import { readableRepositories } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';
import { memberFor, REXILLAR_ORG } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import GitHubRecord from '@/models/GitHubRecord';
import OrganizationTask from '@/models/OrganizationTask';
import WorkspaceMember from '@/models/WorkspaceMember';

const ROLES = new Set(['ADMIN', 'MAINTAINER', 'MENTOR', 'CONTRIBUTOR', 'VIEWER']);
const ADMISSION_STATES = new Set(['PENDING', 'ADMITTED', 'REVOKED']);

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const currentMember = await memberFor(session);

    const readable = await readableRepositories(session, REXILLAR_ORG).catch(() => []);
    const [members, openTasks, openGitHub] = await Promise.all([
      WorkspaceMember.find().sort({ admissionStatus: 1, role: 1, updatedAt: -1 }).lean(),
      OrganizationTask.find({ organization: REXILLAR_ORG, status: { $nin: ['DONE', 'CANCELLED'] } })
        .select('ownerGithubLogin')
        .lean(),
      GitHubRecord.find({ org: REXILLAR_ORG, state: 'open', repository: { $in: readable } })
        .select('assignees')
        .lean(),
    ]);

    const taskLoad = new Map();
    for (const t of openTasks) {
      if (t.ownerGithubLogin) {
        taskLoad.set(t.ownerGithubLogin, (taskLoad.get(t.ownerGithubLogin) || 0) + 1);
      }
    }

    const ghLoad = new Map();
    for (const r of openGitHub) {
      for (const login of r.assignees || []) {
        ghLoad.set(login, (ghLoad.get(login) || 0) + 1);
      }
    }

    return NextResponse.json({
      success: true,
      currentRole: currentMember.role,
      data: members.map(m => ({
        _id: m._id,
        githubLogin: m.githubLogin || '',
        role: m.role,
        isMentor: m.isMentor ?? (m.role === 'MENTOR'),
        admissionStatus: m.admissionStatus || 'PENDING',
        availability: m.availability || 'available',
        skills: m.optedInSkills || [],
        openTasks: m.githubLogin ? (taskLoad.get(m.githubLogin) || 0) : 0,
        openGitHub: m.githubLogin ? (ghLoad.get(m.githubLogin) || 0) : 0,
        joinedAt: m.createdAt,
      })),
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}

export async function PATCH(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const currentMember = await memberFor(session);
    if (currentMember.role !== 'ADMIN') {
      return NextResponse.json({ success: false, error: 'Owner permission required to manage members.' }, { status: 403 });
    }

    const body = await request.json();
    if (!body.memberId || !mongoose.isValidObjectId(body.memberId)) {
      return NextResponse.json({ success: false, error: 'Valid memberId required.' }, { status: 400 });
    }

    const update = {};
    if (typeof body.isMentor === 'boolean') update.isMentor = body.isMentor;
    if (ROLES.has(body.role)) update.role = body.role;
    if (ADMISSION_STATES.has(body.admissionStatus)) {
      update.admissionStatus = body.admissionStatus;
      if (body.admissionStatus === 'ADMITTED') {
        update.admittedAt = new Date();
        update.admittedBy = session.userId;
      }
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ success: false, error: 'Provide a valid role or admissionStatus.' }, { status: 400 });
    }

    const updated = await WorkspaceMember.findByIdAndUpdate(
      body.memberId,
      { $set: update },
      { new: true },
    ).lean();
    if (!updated) return NextResponse.json({ success: false, error: 'Member not found.' }, { status: 404 });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
