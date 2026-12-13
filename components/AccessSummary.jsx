'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function AccessSummary() {
  const [access, setAccess] = useState(null);
  const [repo, setRepo] = useState('');
  const [version, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setAccess(null);
    fetch('/api/hq/access?details=1&repo=' + encodeURIComponent(repo), { signal:controller.signal, cache:'no-store' })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setAccess(data);
      }).catch(() => { if (!controller.signal.aborted) setAccess({ unavailable: true }); });
    return () => controller.abort();
  }, [repo, version]);

  const labels = { ADMIN:'Owner', MAINTAINER:'Maintainer', CONTRIBUTOR:'Contributor', MENTOR:'Mentor', VIEWER:'Member (viewer)' };
  const githubMembership = { ACTIVE:'Active organization member', INVITED:'Invitation pending on GitHub',
    OUTSIDE:'No Rexillar organization membership found', UNKNOWN:'GitHub membership verification unavailable' };
  return <section className="space-y-3 border-y border-white/10 py-5 text-sm text-zinc-300">
    <div className="rx-between"><h2>Rexillar access</h2>
      <button className="rx-link" disabled={!access} onClick={() => retry(v=>v+1)}>Recheck access</button>
    </div>
    {!access ? <p role="status">Checking access…</p> : <>
      {access.status && <p><strong className="text-zinc-100">{access.admitted ? labels[access.role] : access.status === 'REVOKED' ? 'Team access revoked' : 'Public reader'}</strong>
        {' · '}{access.admitted ? 'Admitted to HQ' : access.status === 'PENDING' ? 'Awaiting team approval' :
          access.status === 'MEMBERSHIP_UNVERIFIED' ? 'GitHub membership needs verification' : 'Public repositories only'}</p>}
      {access.status && <p>Public reviews · {access.reviewWrite ? 'Can post and reply' : access.status === 'REVOKED' ? 'Unavailable' : 'Read only'}</p>}
      {githubMembership[access.githubOrgMembership] && <p>GitHub · {githubMembership[access.githubOrgMembership]}</p>}
      {access.status && !access.admitted && <p>GitHub sign-in gives you public browsing. Ask an HQ owner to check your handle in Community → Members. If this is the wrong account, sign out and switch GitHub accounts.</p>}
      {access.unavailable ? <p role="alert">Verification unavailable. Recheck access when GitHub is reachable.</p> :
        access.admitted && (access.repositories?.length ? <>
          <select aria-label="Inspect repository access" className="max-w-full rounded-lg border border-white/15 bg-zinc-900 p-2" value={access.repo || ''} onChange={e=>setRepo(e.target.value)}>
            {!access.repo && <option value="">Choose an accessible repository</option>}
            {access.repositories.map(name=><option key={name}>{name}</option>)}
          </select>
          {access.repo && <>
            <p>Can read · {access.publish ? 'Eligible to publish a documentation PR' : 'Publishing permission not verified'}</p>
            <p>Last successful sync · {access.sync?.success ? new Date(access.sync.success).toLocaleString() : 'No verified sync yet'}</p>
            {access.sync?.attempted && <p>Last attempt · {new Date(access.sync.attempted).toLocaleString()} {access.sync.failed && ' · Failed'}</p>}
          </>}
        </> : <p>No repositories are available to this account. Ask a maintainer to confirm the selection.</p>)}
      {access.checked && <p className="text-xs text-zinc-400">HQ access checked at {new Date(access.checked).toLocaleTimeString()}</p>}
      {access.canManage && <Link href="/hq/diagnostics" className="rx-link">GitHub diagnostics</Link>}
    </>}
  </section>;
}
