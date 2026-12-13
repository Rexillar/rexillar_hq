import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/require-session';
import { publicPath, publicRead } from '@/lib/github-public';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { response } = await requireSession(request);
  if (response) return response;
  const path = publicPath(params.resource, new URL(request.url).searchParams);
  if (!path) return NextResponse.json({}, {status:400});
  try {
    const {status, data} = await publicRead(path);
    return NextResponse.json(data, {status, headers:{
      'Cache-Control': status === 200 ? 'private, max-age=60' : 'no-store',
    }});
  } catch {
    return NextResponse.json({}, {status:502});
  }
}
