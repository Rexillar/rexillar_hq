'use client';

import { isLegacyHQ, verifiedHQ } from '@/lib/repo-identity';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingRows } from './WorkspaceLoading';
import { useWorkspaceAccess, WorkspaceAccess } from './WorkspaceAccess';
import { PublicCommits } from './CommitGraph';
import PublicDocumentation from './PublicDocumentation';
import AppShell from '@/components/AppShell';
import { loadPublicSection, publicRepositories, sections } from '@/lib/public-reader';

// Public document contents never depend on admission. The shell can still
// offer members their team tabs without delaying the repository read.
export function PublicDocsEntry({ initialRepo }) {
  const access = useWorkspaceAccess();
  return <PublicWorkstation section="docs" initialRepo={initialRepo} access={access}/>;
}

export default function PublicWorkstation({ section = 'architecture', initialRepo = '', access = { admitted: false } }) {
  const router = useRouter();
  const [repos, setRepos] = useState([]);
  const [repo, setRepo] = useState(() => initialRepo || (typeof window !== 'undefined' && new URLSearchParams(location.search).get('repo')) || '');
  const [path, setPath] = useState('');
  const [result, setResult] = useState(null);
  const [listError, setListError] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const catalog = await publicRepositories();
      const names = catalog.map(repo => repo.name);
      if (controller.signal.aborted) return;
      setRepos(names);
      let target = initialRepo || new URLSearchParams(location.search).get('repo');
      if (isLegacyHQ(target) && !names.some(isLegacyHQ)) target = catalog.find(verifiedHQ)?.name || target;
      if (target && names.length) {
        const matched = names.find(name => name.toLowerCase() === target.toLowerCase());
        setRepo(matched || '');
        if (!matched) setListError('Repository unavailable. Choose another public repository or check your workspace access.');
        return;
      }
      setRepo(current => names.includes(current) ? current : names[0] || '');
      if (!names.length) setListError('No public repositories.');
    }
    setListError('');
    load().catch(e => { if (!controller.signal.aborted) setListError(e.message); });
    return () => controller.abort();
  }, [retry, initialRepo, section]);

  useEffect(() => {
    const controller = new AbortController();
    setError(''); setResult(null);
    if (section !== 'docs' && repos.includes(repo)) loadPublicSection(repo, section, path, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [repo, repos, section, path, retry]);

  return <WorkspaceAccess.Provider value={access}><AppShell publicView repository={repo}><main className="min-w-0 space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm text-zinc-400">Rexillar · Public repositories</p><h1 className="text-2xl font-semibold">{sections[section]}</h1></div>
      {repos.length > 0 && <select aria-label="Public repository" className="min-w-0 max-w-full rounded border border-white/15 bg-zinc-900 px-3 py-2" value={repo} onChange={e => router.push('/explore/' + section + '?repo=' + encodeURIComponent(e.target.value))}>{!repo && <option disabled value="">Choose a repository</option>}{repos.map(name => <option key={name}>{name}</option>)}</select>}
    </header>
    {(listError || error) ? <p role="alert">{listError || error} <button className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button></p> : section === 'docs' && repos.includes(repo) ? <PublicDocumentation key={repo} repo={repo}/> : !result ? <LoadingRows label="Loading repository content"/> :
    <section className="min-w-0 space-y-3 rounded-lg border border-white/10 p-4">
      {path && <button className="break-all text-sm text-lime-300" onClick={() => setPath(path.split('/').slice(0,-1).join('/'))}>← {path}</button>}
      {result.files && <ul className="divide-y divide-white/10">{result.files.map(file => <li key={file.path}><button className="w-full break-all py-2 text-left" onClick={() => setPath(file.path)}>{file.name}{file.type === 'dir' ? '/' : ''}</button></li>)}</ul>}
      {result.text !== undefined && <><h2 className="break-all font-medium">{result.filename}</h2><pre className="whitespace-pre-wrap break-words text-sm">{result.text}</pre></>}
      {result.message && <p>{result.message}</p>}
      {result.commits && <PublicCommits key={repo} commits={result.commits}/>}
      {result.rows && (result.rows.length ? <ul className="divide-y divide-white/10">{result.rows.map(row => <li key={row.id} className="py-3"><details><summary className="cursor-pointer break-words">{row.meta} {row.title}</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm text-zinc-300">{row.detail || 'No additional description.'}</p></details></li>)}</ul> : <p>No public entries in this view.</p>)}
    </section>}
  </main></AppShell></WorkspaceAccess.Provider>;
}
