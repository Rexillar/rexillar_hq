'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';

export default function PublicRepositories() {
  const [repos, setRepos] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError('');
      const rows = [];
      for (let page = 1; ; page++) {
        const response = await fetch('https://api.github.com/orgs/Rexillar/repos?type=public&per_page=100&page=' + page, {
          credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal
        });
        if (!response.ok) throw new Error('GitHub could not load the public repository list.');
        const batch = await response.json();
        rows.push(...batch.filter(repo => !repo.private && repo.owner.login.toLowerCase() === 'rexillar'));
        if (batch.length < 100) break;
      }
      setRepos(rows);
    }
    load().catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [attempt]);
  return <AppShell publicView><main className="space-y-6">
    <header><h1 className="text-2xl font-semibold">Explore Rexillar</h1><p className="text-zinc-400">Browse public repositories and find work to contribute to.</p></header>
    {error ? <div role="alert">{error} <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry</button></div> : !repos ? <p role="status">Loading repositories…</p> : !repos.length ? <p>No public repositories yet.</p> :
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
