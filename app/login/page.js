'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { workspaceDestination } from '@/lib/workspace-destination';
import Logo from '@/components/Logo';
import WorkspaceIntro from '@/components/WorkspaceIntro';

export default function LoginPage() {
  const [start, setStart] = useState('/api/auth/github/start');
  const [error, setError] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = workspaceDestination(params.get('next'));
    if (next !== '/hq/home') setStart('/api/auth/github/start?next=' + encodeURIComponent(next));
    setError(params.has('error'));
  }, []);
  return <main className="rx-login">
    <Link href="/" aria-label="REXILLAR HQ home"><Logo size="md"/></Link>
    <WorkspaceIntro title="Review changes together."
      action={<a className="rx-primary" href={start}>Continue with GitHub <ArrowRight size={19}/></a>}>
      See the pull requests waiting for you. Share a commit and keep feedback in one thread.
    </WorkspaceIntro>
    {error && <p role="alert">GitHub sign-in didn’t finish. Try again or check your GitHub account.</p>}
    <p>Sign in to join public discussions. Private projects require a team invitation.</p>
    <footer><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></footer>
  </main>;
}
