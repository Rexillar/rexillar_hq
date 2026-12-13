'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { WorkspaceAccess } from './WorkspaceAccess';
import AppShell from './AppShell';
import PublicWorkstation from './PublicWorkstation';
import PublicRepositories from './PublicRepositories';

const byRoute = { architecture: 'architecture', git: 'git', docs: 'docs', knowledge: 'docs', impact: 'pulls', triage: 'issues', release: 'releases', delivery: 'releases', members: 'contributors', planner: 'issues', decisions: 'docs', room: 'issues', team: 'contributors' };

export default function WorkspaceReadBoundary({ children, publicSection }) {
  const pathname = usePathname();
  const [access, setAccess] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/hq/access', { cache: 'no-store', signal: controller.signal })
      .then(async r => r.ok ? await r.json() : { admitted: false })
      .then(value => { if (!controller.signal.aborted) setAccess(value); })
      .catch(() => { if (!controller.signal.aborted) setAccess({ admitted: false }); });
    return () => controller.abort();
  }, []);
  if (!access) return <WorkspaceAccess.Provider value={{}}>
    <AppShell publicView><div role="status" aria-label="Loading workspace" className="hq-nav-loading"><i/><i/><i/></div></AppShell>
  </WorkspaceAccess.Provider>;
  const section = publicSection || byRoute[pathname.split('/')[2] || pathname.split('/')[1]];
  return <WorkspaceAccess.Provider value={access}>
    {access.admitted ? children : section ? <PublicWorkstation key={section} section={section} /> : <PublicRepositories />}
  </WorkspaceAccess.Provider>;
}
