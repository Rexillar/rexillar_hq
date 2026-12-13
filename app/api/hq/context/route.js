import { resolveReadTarget } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { buildContextGraph } from '@/lib/context-graph';
import { memberFor } from '@/lib/rexillar';
import { requireSession } from '@/lib/require-session';

export const runtime = 'nodejs';

export async function GET(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const member = await memberFor(session);

    const { repo, allowed } = await resolveReadTarget(session, 'Rexillar', new URL(request.url).searchParams.get('repo') || '');
    const graph = await buildContextGraph({ repo, allowed, canEdit: ['ADMIN','MAINTAINER'].includes(member.role) });
    return NextResponse.json({ success: true, data: graph });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
}
