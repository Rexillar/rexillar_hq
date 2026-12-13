'use client';

import { useEffect, useState } from 'react';
import AppShell from './AppShell';
import { signInPath } from '@/lib/workspace-destination';
import { usePathname, useRouter } from 'next/navigation';
import PublicWorkstation from './PublicWorkstation';
import TeamAccessGuide from './TeamAccessGuide';

import { WorkspaceAccess } from './WorkspaceAccess';
import WorkspaceLoading from './WorkspaceLoading';
import { publicRepositories } from '@/lib/public-reader';

const titles = { architecture: 'Architecture', git: 'Git history', docs: 'Documentation', projects: 'Projects', members: 'Community', team: 'Team', room: 'Discussion', rexillar: 'My Work', knowledge: 'Team docs', delivery: 'Delivery' };
const byRoute = { architecture: 'architecture', git: 'git', docs: 'docs', knowledge: 'docs', triage: 'issues', release: 'releases', delivery: 'releases', members: 'contributors' };

export default function WorkspaceReadBoundary({ children, persistent, publicSection }) {
  const router = useRouter();
  const pathname = usePathname();
  const direct = pathname === '/hq/room/reviews' || pathname === '/hq/home';
  const [manage, setManage] = useState(false);
  const [mode, setMode] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (direct) {
      setMode('loading');
      setProblem('');
      return;
    }
    let controller;
    let mounted = true;
    // Start independent public work without waiting for the membership round trip.
    publicRepositories().catch(() => {});
    async function check() {
      if (controller) return;
      const request = new AbortController();
      controller = request;
      const timer = setTimeout(() => request.abort(), 8000);
      try {
        const response = await fetch('/api/hq/access', { cache:'no-store', signal:request.signal });
        if (!mounted) return;
        if (response.status === 401) {
          setMode('loading');
          router.replace(signInPath(location.pathname + location.search));
          return;
        }
        if (!response.ok) throw new Error();
        const { admitted, canManage } = await response.json();
        if (typeof admitted !== 'boolean') throw new Error();
        if (!mounted || request.signal.aborted) return;
        setProblem('');
        setManage(canManage);
        setMode(admitted ? 'organization' : 'public');
      } catch {
        if (mounted) {
          setMode('loading');
          setManage(false);
          setProblem('Couldn’t check your access. Check your connection and retry.');
        }
      } finally {
        clearTimeout(timer);
        controller = null;
      }
    }
    const visibleCheck = () => { if (!document.hidden) check(); };
    check();
    const interval = setInterval(visibleCheck, 30000);
    document.addEventListener('visibilitychange', visibleCheck);
    window.addEventListener('focus', visibleCheck);
    return () => {
      mounted = false;
      controller?.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', visibleCheck);
      window.removeEventListener('focus', visibleCheck);
    };
  }, [direct, attempt, router]);

  const frame = content => persistent ?
    <WorkspaceAccess.Provider value={direct ? null : {admitted:mode === 'organization', canManage:manage}}>
      <AppShell persistent wide publicView={!direct && mode === 'public'}>{content}</AppShell>
    </WorkspaceAccess.Provider> : content;
  if (direct) return frame(children);
  const key = pathname.split('/')[2] || pathname.split('/')[1];
  if (mode === 'loading') return frame(<WorkspaceLoading title={titles[key] || 'Rexillar'} problem={problem}
    retry={() => { setProblem(''); setAttempt(n => n + 1); }}/>);
  if (mode === 'organization') return frame(<WorkspaceAccess.Provider value={{admitted:true,canManage:manage}}>{children}</WorkspaceAccess.Provider>);
  const section = publicSection === 'issues' ? 'issues' : byRoute[key];
  return frame(<WorkspaceAccess.Provider value={{ admitted:false }}>{section ? <PublicWorkstation key={section} section={section}/> : <TeamAccessGuide section={publicSection || key || 'overview'}/>}</WorkspaceAccess.Provider>);
}
