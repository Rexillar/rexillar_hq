import { canonicalName } from '@/lib/repo-identity';
import { projectNames } from '@/lib/repository-reads';
import { projectScope } from '@/lib/project-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { fetchOrgRepos, memberFor, requireMaintainer, REXILLAR_ORG } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import OrganizationProject from '@/models/OrganizationProject';
import WorkspaceIntegration from '@/models/WorkspaceIntegration';

const statuses = new Set(['PROPOSED', 'PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']);
const healthStates = new Set(['ON_TRACK', 'AT_RISK', 'BLOCKED', 'UNKNOWN']);
const cleanIdentifier = value => String(value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');

async function bootstrapOrgProjects(existingIntegration) {
  try {
    const orgRepos = await fetchOrgRepos();
    const selected = (existingIntegration?.selectedRepositories || []).map(name => canonicalName(name, orgRepos));
    const targetRepos = selected.length
      ? orgRepos.filter(r => selected.includes(r.name))
      : orgRepos.filter(r => !r.archived);

    if (!targetRepos.length) return;

    const ops = targetRepos.map(repo => {
      const identifier = cleanIdentifier(repo.name).slice(0, 16) || 'REPO';
      return {
        updateOne: {
          filter: { organization: REXILLAR_ORG, identifier },
          update: {
            $setOnInsert: {
              organization: REXILLAR_ORG,
              name: repo.name === 'rexillar_hq' ? 'Rexillar HQ' : repo.name,
              identifier,
              description: repo.description || `Open-source ${REXILLAR_ORG}/${repo.name} repository.`,
              status: 'ACTIVE',
              health: 'ON_TRACK',
              repositoryNames: [repo.name],
            },
          },
          upsert: true,
        },
      };
    });

    await OrganizationProject.bulkWrite(ops, { ordered: false });
  } catch {
    // Ignore public GitHub bootstrap errors so local projects still load.
  }
}

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    await dbConnect();
    const member = await memberFor(session);
    const status = new URL(request.url).searchParams.get('status');
    const filter = { organization: REXILLAR_ORG, ...(statuses.has(status) ? { status } : {}) };

    let [projects, integration] = await Promise.all([
      OrganizationProject.find(filter).sort({ updatedAt: -1 }).lean(),
      WorkspaceIntegration.findOne({ key: 'rexillar-github' }).lean(),
    ]);

    if (!status && projects.length === 0 && ['ADMIN', 'MAINTAINER'].includes(member.role)) {
      await bootstrapOrgProjects(integration);
      projects = await OrganizationProject.find(filter).sort({ updatedAt: -1 }).lean();
    }

    const { repositories, unavailable } = await projectScope(session, REXILLAR_ORG);
    const allCount = projects.length;
    const links = projectNames(repositories);
    projects = projects.filter(project => (project.repositoryNames || []).every(name => links.includes(name)))
      .map(project => ({ ...project, repositoryNames: (project.repositoryNames || []).map(name => repositories.includes(name) ? name : 'rexillar_hq') }));

    return NextResponse.json({
      success: true,
      data: projects,
      repositoryCheckUnavailable: unavailable,
      filtered: !unavailable && allCount > 0 && !projects.length,
      repositories,
      member: { role: member.role, githubLogin: member.githubLogin },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}

export async function POST(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    await dbConnect();
    const member = await requireMaintainer(session);
    const body = await request.json();
    const name = String(body.name || '').trim();
    const identifier = cleanIdentifier(body.identifier);
    const description = String(body.description || '').trim();

    if (!name || name.length > 120) {
      return NextResponse.json({ success: false, error: 'Provide a project name of 120 characters or fewer.' }, { status: 400 });
    }
    if (!identifier || identifier.length > 16) {
      return NextResponse.json({ success: false, error: 'Provide a project identifier using letters, numbers, hyphens, or underscores.' }, { status: 400 });
    }

    const allowedRepositories = new Set((await projectScope(session, REXILLAR_ORG)).repositories);

    const repositoryNames = Array.isArray(body.repositoryNames)
      ? [...new Set(body.repositoryNames.map(value => String(value).trim()).filter(Boolean))]
      : [];
    if (repositoryNames.some(repoName => !allowedRepositories.has(repoName))) {
      return NextResponse.json({ success: false, error: 'Projects can only link repositories available in this workspace.' }, { status: 400 });
    }

    const project = await OrganizationProject.create({
      organization: REXILLAR_ORG,
      name,
      identifier,
      description,
      status: statuses.has(body.status) ? body.status : 'PLANNED',
      health: healthStates.has(body.health) ? body.health : 'UNKNOWN',
      ownerUserId: session.userId,
      ownerGithubLogin: member.githubLogin || session.githubLogin || '',
      repositoryNames,
      targetDate: body.targetDate ? new Date(body.targetDate) : null,
    });
    return NextResponse.json({ success: true, data: project }, { status: 201 });
  } catch (error) {
    const duplicate = error?.code === 11000;
    return NextResponse.json(
      { success: false, error: duplicate ? 'This project identifier already exists.' : error.message },
      { status: duplicate ? 409 : 500 },
    );
  }
}
