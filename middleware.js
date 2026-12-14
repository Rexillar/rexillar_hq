import { signInPath } from '@/lib/workspace-destination';
import { NextResponse } from 'next/server';
// Keep the Edge middleware bundle limited to signed JWT primitives. Importing
// jose's package root also pulls JWE decompression support that Edge does not
// provide, even though OPS never encrypts session tokens.
import { jwtVerify } from 'jose/jwt/verify';
import { SignJWT } from 'jose/jwt/sign';

const SESSION_COOKIE = 'ops_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SESSION_RENEWAL_WINDOW_SECONDS = 60 * 60 * 24 * 7;
const encoder = new TextEncoder();
const publicPages = new Set(['/', '/login', '/demo', '/about', '/privacy', '/terms', '/recallgate', '/sentinel']);
const workspacePages = ['/hq', '/rexillar', '/team', '/personal', '/account', '/explore'];
const workspaceApis = ['/api/hq', '/api/rexillar', '/api/personal', '/api/tasks'];
const publicAuthApis = new Set(['/api/auth/github/start', '/api/auth/github/callback', '/api/auth/login', '/api/auth/logout', '/api/auth/me']);
const isWithin = (pathname, route) => pathname === route || pathname.startsWith(route + '/');
const legacyPages = ['/books', '/calendar', '/college', '/forge', '/gate', '/gsoc', '/learning', '/life', '/meetings', '/people', '/projects', '/reviews', '/tasks', '/today', '/index.html'];

async function getValidSession(token) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || !token) return null;
  try {
    const { payload } = await jwtVerify(token, encoder.encode(secret), { issuer: 'ops', audience: 'ops-web' });
    return payload;
  } catch {
    return null;
  }
}

async function renewSession(payload) {
  return new SignJWT({ email: payload.email, name: payload.name, githubLogin: payload.githubLogin || '' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('ops')
    .setAudience('ops-web')
    .setSubject(String(payload.sub))
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(encoder.encode(process.env.SESSION_SECRET));
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;
  const authCookie = request.cookies.get(SESSION_COOKIE);

  if (publicPages.has(pathname) || isWithin(pathname, '/_next') || publicAuthApis.has(pathname)) {
    return NextResponse.next();
  }

  if (legacyPages.some(route => isWithin(pathname, route))) {
    const destination = pathname === '/index.html' ? '/' : isWithin(pathname, '/tasks') ? '/personal' : '/hq';
    return NextResponse.redirect(new URL(destination, request.url));
  }

  const isApi = isWithin(pathname, '/api');
  if (isApi && !workspaceApis.some(route => isWithin(pathname, route))) {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
  }
  // GitHub authenticates webhook requests with its signature in the handler.
  if (pathname === '/api/rexillar/webhook') return NextResponse.next();
  if (!isApi && !workspacePages.some(route => isWithin(pathname, route))) return NextResponse.next();

  const session = await getValidSession(authCookie?.value);
  if (!session) {
    if (isApi) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
    const loginUrl = new URL(signInPath(pathname + request.nextUrl.search), request.url);
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next();
  const secondsUntilExpiry = (session.exp || 0) - Math.floor(Date.now() / 1000);
  if (secondsUntilExpiry < SESSION_RENEWAL_WINDOW_SECONDS) {
    response.cookies.set({
      name: SESSION_COOKIE,
      value: await renewSession(session),
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
