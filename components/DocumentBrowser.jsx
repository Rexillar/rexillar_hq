'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, FileText, Folder, Link2, PanelLeft, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { documentTree, documentLink } from '@/lib/documentation';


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

function Explorer({ repo, files, current, choose, isPublic, incomplete, reload, close }) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(null);
  const [failed, setFailed] = useState('');
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const root = useMemo(() => documentTree(files), [files]);
  const needle = query.trim().toLowerCase();
  const results = needle ? files.filter(path => path.toLowerCase().includes(needle) ||
    search?.matches.includes(path)) : [];
  const remaining = !search || search.cursor < search.total;

  async function searchContents(e) {
    e.preventDefault();
    if (busy || !needle || !remaining) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFailed('');
    try {
      const response = await fetch('/api/rexillar/document-search', {
        method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({repo,query:needle,public:!!isPublic,offset:search?.cursor || 0,revision:search?.revision}),
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.matches)) throw new Error(result.error || 'Search unavailable.');
      if (!controller.signal.aborted) setSearch({...result,
        matches:[...(search?.matches || []), ...result.matches],skipped:(search?.skipped || 0)+result.skipped});
    } catch (error) {
      if (!controller.signal.aborted) { setSearch(null); setFailed(error.message); }
    } finally { if (!controller.signal.aborted) setBusy(false); }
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
          maxLength={200} onChange={e => { request.current?.abort(); setBusy(false); setQuery(e.target.value); setSearch(null); setFailed(''); }} className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none"/>
      </label>
      {needle && <div className="space-y-1 text-xs text-zinc-400">
        {remaining && <button type="submit" className="min-h-8 text-[#C8F65D]" disabled={busy}>
          {busy ? 'Searching…' : search ? 'Search remaining contents' : 'Search file contents'}
        </button>}
        <p role="status">{results.length} matches · {search?.cursor || 0}/{search?.total ?? files.length} files checked</p>
        {failed && <p role="alert">{failed}</p>}
        {!!search?.skipped && <p>{search.skipped} files unavailable or too large.</p>}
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
