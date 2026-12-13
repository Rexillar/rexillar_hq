'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, FileText, Folder, Link2, PanelLeft, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { documentTree, documentLink } from '@/lib/documentation';
import { loadPublicSection } from '@/lib/public-reader';

function Tree({ node, prefix = '', current, choose }) {
  const entry = path => (
    <button key={path} type="button" title={path} aria-current={current === path ? 'page' : undefined}
      className="doc-item" onClick={() => choose(path)}>
      <FileText size={15}/><span className="truncate">{path.split('/').pop()}</span>
    </button>
  );
  return <>
    {node.files.map(entry)}
    {Array.from(node.folders, ([name, folder]) => {
      const path = prefix + name + '/';
      return <details key={path} open={path === 'docs/' || current.startsWith(path)}>
        <summary className="doc-item"><ChevronRight size={14}/><Folder size={15}/><span className="truncate">{name}</span></summary>
        <div className="ml-3 border-l border-white/10 pl-1">
          <Tree node={folder} prefix={path} current={current} choose={choose}/>
        </div>
      </details>;
    })}
  </>;
}

async function readSource(repo, path, isPublic, signal) {
  if (isPublic) {
    const result = await loadPublicSection(repo, 'docs', path, signal);
    if (result.text == null) throw new Error('Preview unavailable');
    return result.text;
  }
  const params = new URLSearchParams({ repo, path, contentOnly: '1' });
  const response = await fetch('/api/hq/docs?' + params, { signal, cache: 'no-store' });
  const json = await response.json();
  if (!response.ok || typeof json.data?.text !== 'string') throw new Error('Preview unavailable');
  return json.data.text;
}

function Explorer({ repo, files, current, choose, isPublic, incomplete, reload, close }) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [sources, setSources] = useState(new Map());
  const [failed, setFailed] = useState(0);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const root = useMemo(() => documentTree(files), [files]);
  const needle = query.trim().toLowerCase();
  const results = needle ? files.filter(path => path.toLowerCase().includes(needle) ||
    sources.get(path)?.includes(needle)) : [];
  const missing = files.filter(path => !sources.has(path));
  async function searchContents(e) {
    e.preventDefault();
    if (busy || !needle || !missing.length) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFailed(0);
    // Only search contents on request. Limit simultaneous GitHub reads and retain results in this view.
    const batch = missing.slice(0, 30);
    const worker = async () => {
      while (batch.length && !controller.signal.aborted) {
        const path = batch.shift();
        try {
          const text = await readSource(repo, path, isPublic, controller.signal);
          if (!controller.signal.aborted) setSources(old => new Map(old).set(path, text.toLowerCase()));
        } catch {
          if (!controller.signal.aborted) setFailed(n => n + 1);
        }
      }
    };
    await Promise.all([worker(), worker()]);
    if (!controller.signal.aborted) setBusy(false);
  }
  return <div className="flex min-h-0 flex-col gap-3">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-zinc-100">Files <span className="ml-1 font-mono text-xs text-zinc-400">{files.length}</span></h2>
      <div className="flex">
        <button type="button" className="doc-tool" aria-label="Refresh files" onClick={reload}><RefreshCw size={15}/></button>
        {close && <button type="button" className="doc-tool" aria-label="Close files" onClick={close}><X size={18}/></button>}
      </div>
    </div>
    <form onSubmit={searchContents} className="space-y-2">
      <label className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/20 px-3 focus-within:border-lime-300">
        <Search size={15} className="shrink-0 text-zinc-400"/>
        <input type="search" aria-label="Search documents" placeholder="Search documents" value={query}
          onChange={e => setQuery(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none"/>
      </label>
      {needle && <div className="space-y-1 text-xs text-zinc-400">
        {missing.length > 0 && <button type="submit" className="min-h-8 text-[#C8F65D]" disabled={busy}>
          {busy ? 'Searching…' : sources.size ? 'Search remaining contents' : 'Search file contents'}
        </button>}
        <p role="status">{results.length} matches · {sources.size}/{files.length} contents searched</p>
        {failed > 0 && <p>{failed} files unavailable. Try again.</p>}
      </div>}
    </form>
    {incomplete && <p role="status" className="text-xs text-amber-200">GitHub returned an incomplete file list. Refresh files to retry.</p>}
    <div className="min-h-0 overflow-y-auto overscroll-contain">
      {needle ? results.map(path => <button key={path} className="doc-item break-all" aria-current={path === current ? 'page' : undefined}
        onClick={() => choose(path)}>{path}</button>) : <Tree node={root} current={current} choose={choose}/>}
    </div>
  </div>;
}

export function useDocumentBase(repo) {
  return usePathname() + '?repo=' + encodeURIComponent(repo);
}

export default function DocumentBrowser({ repo, files, filePath, isPublic, reload, incomplete, children, actions, confirmLeave }) {
  const router = useRouter();
  const base = useDocumentBase(repo);
  const [hidden, setHidden] = useState(false);
  const [mobile, setMobile] = useState(false);
  const dialog = useRef(null);
  const top = useRef(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 959px)');
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  function choose(path) {
    if (path !== filePath && confirmLeave && !confirmLeave()) return;
    dialog.current?.close();
    if (path !== filePath) router.push(documentLink(base, path), { scroll: false });
    top.current?.closest('.hq-content')?.scrollTo(0, 0);
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(documentLink(base, filePath), location.origin).href);
      toast.success('Document link copied');
    } catch { toast.error('Could not copy the link. Copy the address from your browser.'); }
  }
  const explorer = <Explorer key={repo} {...{ repo, files, current: filePath, choose, isPublic, incomplete, reload }}
    close={mobile ? () => dialog.current?.close() : null}/>;
  return <div ref={top} className="flex min-w-0 items-start gap-5">
    {mobile ? <dialog ref={dialog} aria-label="Document files" className="doc-drawer" onClick={e => {
      if (e.target === dialog.current && e.clientX > dialog.current.getBoundingClientRect().right) dialog.current.close();
    }}>{explorer}</dialog> : !hidden && <aside aria-label="Document files" className="doc-explorer">{explorer}</aside>}
    <section className="min-w-0 flex-1">
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button type="button" className="doc-tool" aria-label={mobile ? 'Browse files' : hidden ? 'Show files' : 'Hide files'}
          onClick={() => mobile ? dialog.current.showModal() : setHidden(!hidden)}><PanelLeft size={16}/>{mobile && 'Files'}</button>
        <span title={filePath} className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-300">{filePath || 'Repository'}</span>
        {filePath && <button className="doc-tool" title="Copy document link" aria-label="Copy document link" onClick={copyLink}><Link2 size={16}/></button>}
        {actions}
      </div>
      {!files.length && !filePath ? <div className="py-14 text-center text-sm text-zinc-300">
        <p>No Markdown files found. Choose another repository or add a README on GitHub.</p>
        <button className="mt-3 text-[#C8F65D]" onClick={reload}>Refresh documents</button>
      </div> : children}
    </section>
  </div>;
}
