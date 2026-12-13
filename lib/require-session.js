import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { refreshSessionMembership } from '@/lib/membership-revalidation';

export async function requireSession(request) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session?.userId) {
    return {
      session: null,
      response: NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 }),
    };
  }
  const pathname = new URL(request.url).pathname;
  if (pathname.startsWith('/api/hq/') ||
      (pathname.startsWith('/api/rexillar/') && !pathname.startsWith('/api/rexillar/public/'))) {
    try {
      session.membershipRestricted = await refreshSessionMembership(session);
    } catch {
      // The organization database may be unavailable. Do not grant protected access
      // on this request, but leave separately authenticated public and personal entry points intact.
      session.membershipRestricted = true;
    }
  }
  return { session, response: null };
}
