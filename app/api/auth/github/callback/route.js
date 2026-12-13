import { workspaceDestination } from '@/lib/workspace-destination';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { createSession, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from '@/lib/auth';
import { exchangeCode, OAUTH_STATE_COOKIE } from '@/lib/github-oauth';
import { inspectGitHubMembership } from '@/lib/github-membership';
import User from '@/models/User';
import OAuthState from '@/models/OAuthState';

export const runtime = 'nodejs';
function failed(request, error) { const url = new URL('/login', request.url); url.searchParams.set('error', error); const response = NextResponse.redirect(url); response.cookies.set({ name: OAUTH_STATE_COOKIE, value: '', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 }); return response; }
export async function GET(request) {
  const { searchParams } = new URL(request.url); const code = searchParams.get('code'); const stateValue = searchParams.get('state');
  if (searchParams.get('error')) return failed(request, 'GitHub authorization was cancelled or denied.');
  if (!code || !stateValue) return failed(request, 'Missing GitHub authorization response.');
  try {
    await dbConnect(); const state = await OAuthState.findOne({ state: stateValue }); const cookieState = request.cookies.get(OAUTH_STATE_COOKIE)?.value || '';
    const stateMatchesCookie = cookieState.length === stateValue.length && cookieState === stateValue;
    if ((!state || state.expiresAt <= new Date()) && !stateMatchesCookie) return failed(request, 'This sign-in request expired. Start sign-in again from this Rexillar domain.');
    const profile = await exchangeCode(code);
    let user = await User.findOne({ primaryGithubId: profile.id });
    if (!user) user = await User.findOne({ primaryEmail: profile.email });
    if (user && user.primaryGithubId && user.primaryGithubId !== profile.id) return failed(request, 'This OPS account is already linked to another GitHub identity.');
    if (!user) user = new User({ primaryGithubId: profile.id, githubLogin: profile.login, primaryEmail: profile.email, displayName: profile.name, authProvider: 'github' });
    else { user.primaryGithubId = profile.id; user.githubLogin = profile.login; user.primaryEmail = profile.email; user.displayName = profile.name; user.authProvider = 'github'; }
    user.avatarUrl = profile.avatarUrl;
    user.personalWorkspaceCreatedAt ||= new Date();
    const membership = await inspectGitHubMembership(profile);
    if (membership) {
      user.githubOrgMembership = membership;
      user.githubOrgMembershipCheckedAt = new Date();
      if (membership === 'ACTIVE') user.githubOrgActiveAt = user.githubOrgMembershipCheckedAt;
    }
    await user.save();
    if (state) await OAuthState.deleteOne({ _id: state._id });
    const response = NextResponse.redirect(new URL(workspaceDestination(state?.nextPath), request.url));
    response.cookies.set({ name: SESSION_COOKIE, value: await createSession(user), httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: SESSION_MAX_AGE_SECONDS });
    response.cookies.set({ name: OAUTH_STATE_COOKIE, value: '', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
    return response;
  } catch (error) { return failed(request, error.message || 'GitHub sign-in could not be completed.'); }
}
