import { projectScope } from '@/lib/project-reads';
import { projectNames, projectRepositoryFilter } from '@/lib/repository-reads';
import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { memberFor, requireMaintainer, REXILLAR_ORG } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import OrganizationProject from '@/models/OrganizationProject';

const statuses = new Set(['PROPOSED', 'PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']);
const healthStates = new Set(['ON_TRACK', 'AT_RISK', 'BLOCKED', 'UNKNOWN']);
function validId(id) { return mongoose.isValidObjectId(id); }

export async function GET(request, { params }) {
  const { session, response } = await requireSession(request); if (response) return response;
  if (!validId(params.id)) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
  try { await dbConnect(); const member = await memberFor(session); const project = await OrganizationProject.findOne({ _id: params.id, organization: REXILLAR_ORG }).lean(); if (!project) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 }); const repos = (await projectScope(session, REXILLAR_ORG)).repositories;
    if ((project.repositoryNames || []).some(name => !projectNames(repos).includes(name))) return NextResponse.json({ success: false, error: 'Repository access required.' }, { status: 403 });
    return NextResponse.json({ success: true, data: project,
      canClaim: ['ADMIN','MAINTAINER'].includes(member.role) && Boolean(member.githubLogin || session.githubLogin)
        && !project.ownerUserId && !project.ownerGithubLogin,
    }); } catch (error) { return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 }); }
}

export async function PATCH(request, { params }) {
  const { session, response } = await requireSession(request); if (response) return response;
  if (!validId(params.id)) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
  try {
    await dbConnect(); const member = await requireMaintainer(session); const body = await request.json(); const update = {};
    if (typeof body.name === 'string' && body.name.trim() && body.name.trim().length <= 120) update.name = body.name.trim();
    if (typeof body.description === 'string' && body.description.length <= 2000) update.description = body.description.trim();
    if (statuses.has(body.status)) { update.status = body.status; if (body.status === 'ARCHIVED') update.archivedAt = new Date(); }
    if (healthStates.has(body.health)) update.health = body.health;
    if ('targetDate' in body) update.targetDate = body.targetDate ? new Date(body.targetDate) : null;
    const claim = body.assignToMe === true;
    if (claim) {
      if (Object.keys(body).length !== 1) return NextResponse.json({ success: false, error: 'Claim the project separately.' }, {status:400});
      const login = member.githubLogin || session.githubLogin;
      if (!login) return NextResponse.json({ success: false, error: 'Connect your GitHub account first.' }, {status:400});
      update.ownerUserId = session.userId;
      update.ownerGithubLogin = login;
    }
    const allowedNames = (await projectScope(session, REXILLAR_ORG)).repositories;
    if (Array.isArray(body.repositoryNames)) { const allowed = new Set(allowedNames); const repos = [...new Set(body.repositoryNames.map(value => String(value).trim()).filter(Boolean))]; if (repos.some(repo => !allowed.has(repo))) return NextResponse.json({ success: false, error: 'Projects can only link selected workspace repositories.' }, { status: 400 }); update.repositoryNames = repos; }
    const project = await OrganizationProject.findOneAndUpdate({ _id: params.id, organization: REXILLAR_ORG, ...projectRepositoryFilter(allowedNames), ...(claim ? { ownerUserId: null, ownerGithubLogin: { $in: [null, ''] } } : {}) }, { $set: update }, { new: true });
    if (!project && claim) return NextResponse.json({success:false,error:'Project unavailable or already assigned. Refresh to check the owner.'}, {status:409});
    if (!project) return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 }); return NextResponse.json({ success: true, data: project });
  } catch (error) { return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 }); }
}
