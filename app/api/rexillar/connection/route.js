import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { fetchOrgRepos, getActiveOrg, getGitHubAuthToken, memberFor, requireMaintainer, syncRexillarRepositories } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';
import WorkspaceIntegration from '@/models/WorkspaceIntegration';

export const runtime = 'nodejs';

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    await dbConnect();
    const member = await memberFor(session);
    const integration = await WorkspaceIntegration.findOne({ key: 'rexillar-github' }).lean();
    const organization = await getActiveOrg();
    const canManage = ['ADMIN', 'MAINTAINER'].includes(member.role);
    const tokenConfigured = Boolean(await getGitHubAuthToken());

    let repositories = [];
    let repositoryError = '';
    if (canManage) {
      try {
        const result = await fetchOrgRepos(organization);
        repositories = result.map(repo => ({ name: repo.name, private: repo.private, archived: repo.archived }));
      } catch (error) {
        repositoryError = error.message;
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        configured: tokenConfigured,
        organization,
        canManage,
        role: member.role,
        repositories,
        selectedRepositories: (organization === integration?.organization) ? (integration?.selectedRepositories || []) : [],
        installUrl: process.env.REXILLAR_GITHUB_APP_INSTALL_URL || '',
        repositoryError,
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}

export async function PUT(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    await dbConnect();
    await requireMaintainer(session);
    const body = await request.json();
    const organization = await getActiveOrg();
    if (body.organization && body.organization !== organization) return NextResponse.json({ success: false, error: 'Only Rexillar is supported.' }, { status: 400 });

    const repositories = body.repositories;
    if (!Array.isArray(repositories) || repositories.some(value => typeof value !== 'string' || !value.trim())) {
      throw new Error('Choose one or more valid repositories.');
    }

    const available = await fetchOrgRepos(organization);
    const allowed = new Set(available.map(repo => repo.name));
    const selectedRepositories = [...new Set(repositories.map(value => value.trim()))];
    if (selectedRepositories.some(name => !allowed.has(name))) {
      return NextResponse.json(
        { success: false, error: `One or more selected repositories were not found under ${organization}.` },
        { status: 400 },
      );
    }

    await WorkspaceIntegration.findOneAndUpdate(
      { key: 'rexillar-github' },
      { $set: { organization, selectedRepositories, lastConnectedAt: new Date(), lastConnectedBy: session.userId } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    const syncResult = await syncRexillarRepositories(organization).catch(() => null);
    return NextResponse.json({ success: true, data: { organization, selectedRepositories, syncedRecords: syncResult?.records ?? 0 } });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 400 },
    );
  }
}
