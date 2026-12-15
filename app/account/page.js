'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GitBranch, LogOut, LockKeyhole, MessageSquare } from 'lucide-react';
import AccessSummary from '@/components/AccessSummary';
import NotificationSettings from '@/components/NotificationSettings';
import AppShell from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import Identity from '@/components/Identity';
import { clearTasksWidget } from '@/lib/tasks-widget';

export default function AccountPage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/me', { credentials: 'include' });
      if (response.status === 401) {
        router.replace('/login?error=Your+session+ended.+Sign+in+again.');
        return;
      }
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      setProfile(result.data.user);
      setError('');
    } catch (reason) {
      setError(reason.message || 'Could not load settings.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  async function signOut() {
    setSigningOut(true);
    try {
      try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('hq:draft:')) sessionStorage.removeItem(k); } catch {}
      await clearTasksWidget();
      const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error('Sign out failed');
      router.replace('/login');
    } catch {
      setError('Sign out failed. Try again.');
      setSigningOut(false);
    }
  }

  const githubConnected = Boolean(profile?.githubLogin);

  return <AppShell>
    <main className="rx-page rx-account">
      <h1>Your account</h1>
      {error && <p role="alert" className="rx-muted">{error} <button className="rx-link" onClick={load}>Retry</button></p>}
      {loading ? <div className="rx-loading" role="status" aria-label="Loading profile"><i/><i/></div> : profile && <>
        <div className="rx-row">
          <Identity name={profile.displayName || profile.githubLogin || 'Rexillar'}/>
          <span><strong>{profile.displayName || profile.githubLogin}</strong>
            {githubConnected ? <p>Signed in as @{profile.githubLogin}</p> :
              <a href="/api/auth/github/start" className="rx-link">Sign in with GitHub</a>}
            {profile.primaryEmail && <small>{profile.primaryEmail}</small>}
          </span>
        </div>
        <AccessSummary/>
        <NotificationSettings/>
        <h2>Who can see your work?</h2>
        <div className="rx-row"><LockKeyhole size={20}/><span><strong>Personal</strong><p>Only you can see your tasks and notes.</p></span></div>
        <div className="rx-row"><MessageSquare size={20}/><span><strong>Review chat</strong><p>Everyone signed in can read the reviews room. Share public work here.</p></span></div>
        <div className="rx-row"><GitBranch size={20}/><span><strong>Rexillar repositories</strong><p>Browse public code after sign-in. Ask a maintainer for private access or permission to make changes.</p></span></div>
        <div className="rx-between">
          <Button variant="secondary" size="sm" onClick={() => router.push('/hq/home')}>Back to Home</Button>
          <Button variant="ghost" size="sm" disabled={signingOut} onClick={signOut}>
            <LogOut size={14}/> {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </>}
    </main>
  </AppShell>;
}
