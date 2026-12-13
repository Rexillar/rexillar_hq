import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { memberFor, syncRexillarRepositories } from '@/lib/rexillar';

export const runtime = 'nodejs';

export async function POST(request) {
  const { session, response } = await requireSession(request);
  if (response) return response;

  try {
    await dbConnect();
    const member = await memberFor(session);
    if (!['ADMIN', 'MAINTAINER'].includes(member.role)) {
      return NextResponse.json({ success: false, error: 'Maintainer permission required.' }, { status: 403 });
    }

    const data = await syncRexillarRepositories();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 502 });
  }
}
