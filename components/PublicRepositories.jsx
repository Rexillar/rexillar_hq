'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { publicRepositories } from '@/lib/public-reader';
import { LoadingRows } from './WorkspaceLoading';
import AppShell from '@/components/AppShell';

export default function PublicRepositories() {
  const [repos, setRepos] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError('');
      const rows = await publicRepositories();
      if (!controller.signal.aborted) setRepos(rows);
    }
    load().catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [attempt]);
  return <AppShell publicView><main className="space-y-6">
    <header><h1 className="text-2xl font-semibold">Explore Rexillar</h1><p className="text-zinc-400">Browse public repositories and find work to contribute to.</p></header>
    {error ? <div role="alert">{error} <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry</button></div> : !repos ? <LoadingRows label="Loading repositories"/> : !repos.length ? <p>No public repositories yet.</p> :
    repos.map(repo => {
      const base = 'https://github.com/Rexillar/' + encodeURIComponent(repo.name);
      return <article key={repo.id} className="space-y-3 rounded-lg border border-white/10 p-5">
        <Link className="text-sm text-lime-300" href={'/rexillar/history/' + encodeURIComponent(repo.name)}>Inspect Git history</Link>
        <h2 className="text-lg font-medium"><a href={base}>{repo.name}</a></h2>
        {repo.description && <p className="text-sm text-zinc-400">{repo.description}</p>}
        <nav aria-label={repo.name + ' resources'} className="flex flex-wrap gap-4 text-sm text-lime-300">{[['Architecture','architecture'],['Branches','branches'],['Issues','issues'],['Pull requests','pulls'],['Releases','releases'],['Documentation','docs']].map(([label,section]) => <Link key={section} href={'/explore/' + section + '?repo=' + encodeURIComponent(repo.name)}>{label}</Link>)}</nav>
      </article>;
    })}</main></AppShell>;
}
