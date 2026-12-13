'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, m } from 'motion/react';
import { BookOpen, GitPullRequest, Plus, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import MarkdownViewer from '@/components/MarkdownViewer';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const CATEGORIES = ['ALL', 'RUNBOOK', 'ARCHITECTURE', 'ONBOARDING', 'SPEC', 'GENERAL'];

export default function KnowledgePage() {
  const params = useSearchParams();
  const router = useRouter();
  const repo = params.get('repo');
  const docId = params.get('doc');
  const [docs, setDocs] = useState([]);
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [openCreate, setOpenCreate] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [editing, setEditing] = useState(false);

  function openDocument(id) {
    const next = new URLSearchParams(params);
    if (id) next.set('doc', id);
    else next.delete('doc');
    const href = '/hq/knowledge' + (next.size ? '?' + next : '');
    if (id) router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  }

  useEffect(() => {
    setEditing(false);
    setSelectedDoc(docs.find(doc => doc._id === docId) || null);
  }, [docId, docs]);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'ARCHITECTURE', content: '' });
  const [error, setError] = useState('');

  const canWrite = ['ADMIN', 'MAINTAINER'].includes(role);
  const canEdit = role === 'ADMIN' || role === 'MAINTAINER';

  const load = useCallback(async (sync = false) => {
    setLoading(true);
    try {
      const res = await fetch(sync ? '/api/hq/documents?sync=1' : '/api/hq/documents', { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not load documents.');
      setDocs(json.data || []);
      setRole(json.member?.role || '');
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter(d => {
      if (category !== 'ALL' && d.category !== category) return false;
      if (!q) return true;
      return d.title.toLowerCase().includes(q) || (d.content || '').toLowerCase().includes(q);
    });
  }, [docs, query, category]);

  async function create(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/hq/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setForm({ title: '', category: 'ARCHITECTURE', content: '' });
      setOpenCreate(false);
      toast.success('Document created');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function saveSelected() {
    if (!selectedDoc) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/hq/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: selectedDoc._id,
          title: selectedDoc.title,
          category: selectedDoc.category,
          content: selectedDoc.content,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setDocs(curr => curr.map(d => (d._id === json.data._id ? json.data : d)));
      openDocument(null);
      toast.success('Document saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              REXILLAR HQ · DOCUMENTATION
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Team docs</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Architecture specs, onboarding guides, and operational runbooks synchronized from your connected repository.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={repo ? "/hq/docs?repo=" + encodeURIComponent(repo) : "/hq/docs"}>
              <Button variant="secondary" size="sm">
                <GitPullRequest size={14} /> Repository docs
              </Button>
            </Link>
            {canWrite && <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Sync from Git
            </Button>}
            {canWrite && (
              <Button variant="primary" size="sm" onClick={() => setOpenCreate(true)}>
                <Plus size={15} /> New document
              </Button>
            )}
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#14161B] pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#C8F65D]"
              placeholder="Search docs and runbooks..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                  category === cat
                    ? 'border-[#C8F65D] bg-[#C8F65D] text-[#0C0D10]'
                    : 'border-white/[0.08] bg-[#14161B] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {cat === 'ALL' ? 'All' : cat.toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {docId && !loading && !error && !docs.some(doc => doc._id === docId) && (
          <p role="status">Document unavailable. <button onClick={() => openDocument(null)} className="text-[#C8F65D]">Browse team docs</button></p>
        )}
        {loading && !docs.length ? (
          <div className="space-y-2"><div className="hq-skeleton" /><div className="hq-skeleton" /></div>
        ) : filtered.length ? (
          <Card>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {filtered.map(doc => (
                <button
                  key={doc._id}
                  type="button"
                  onClick={() => openDocument(doc._id)}
                  className="grid w-full grid-cols-1 items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-white/[0.03] md:grid-cols-12"
                >
                  <div className="min-w-0 md:col-span-6">
                    <div className="truncate text-sm font-semibold text-zinc-100">{doc.title}</div>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">
                      {(doc.content || '').slice(0, 100) || 'Empty document'}
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <Badge tone="neutral">{doc.category}</Badge>
                  </div>
                  <div className="font-mono text-xs text-zinc-400 md:col-span-2">
                    {doc.authorGithubLogin ? `@${doc.authorGithubLogin}` : 'Member'}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 md:col-span-2 md:justify-end">
                    <span>{new Date(doc.updatedAt).toLocaleDateString()}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#C8F65D]">
                      <BookOpen size={13} /> Open
                    </span>
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>
        ) : (
          <Card className="p-6">
            <h2 className="text-base font-semibold text-zinc-100">No documents match this filter</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Click Sync from Git to import repository documentation or create a new document.
            </p>
          </Card>
        )}

        <AnimatePresence>
          {openCreate && (
            <m.div className="portfolio-dialog-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpenCreate(false)}>
              <m.div
                className="portfolio-dialog"
                role="dialog"
                aria-modal="true"
                initial={{ opacity: 0, scale: 0.97, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 6 }}
                onClick={e => e.stopPropagation()}
              >
                <div>
                  <p className="site-eyebrow">NEW DOCUMENT</p>
                  <h2>Create org document</h2>
                </div>
                <form onSubmit={create}>
                  <label>Title<input className="input" required maxLength={200} value={form.title} onChange={e => setForm(c => ({ ...c, title: e.target.value }))} /></label>
                  <label>Category
                    <select className="input" value={form.category} onChange={e => setForm(c => ({ ...c, category: e.target.value }))}>
                      {CATEGORIES.filter(c => c !== 'ALL').map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>Content<textarea className="input textarea" rows={8} value={form.content} onChange={e => setForm(c => ({ ...c, content: e.target.value }))} /></label>
                  <div className="portfolio-form-actions">
                    <Button type="button" variant="secondary" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit" variant="primary" disabled={submitting}>{submitting ? 'Creating…' : 'Create'}</Button>
                  </div>
                </form>
              </m.div>
            </m.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {selectedDoc && (
            <m.div className="hq-drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => openDocument(null)}>
              <m.aside
                className="hq-drawer-panel"
                role="dialog"
                aria-modal="true"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 400, damping: 36 }}
                onClick={e => e.stopPropagation()}
              >
                <header className="hq-drawer-header">
                  <div>
                    <Badge tone="accent">{selectedDoc.category}</Badge>
                    <h2 className="mt-1.5 text-base font-semibold text-zinc-100">{selectedDoc.title}</h2>
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label="Close document" onClick={() => openDocument(null)}>
                    <X size={18} />
                  </Button>
                </header>
                {!editing ? (
                  <div className="hq-drawer-body min-w-0">
                    <div className="mb-4 flex gap-2">
                      <Button variant="secondary" size="sm" onClick={async () => {
                        try { await navigator.clipboard.writeText(location.href); toast.success('Document link copied'); }
                        catch { toast.error('Copy the address from your browser.'); }
                      }}>Copy link</Button>
                      {canEdit && <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>Edit</Button>}
                    </div>
                    <MarkdownViewer content={selectedDoc.content}/>
                  </div>
                ) : <div className="hq-drawer-body">
                  <label>Title
                    <input className="input" disabled={!canEdit} value={selectedDoc.title} onChange={e => setSelectedDoc(c => ({ ...c, title: e.target.value }))} />
                  </label>
                  <label>Category
                    <select className="input" disabled={!canEdit} value={selectedDoc.category} onChange={e => setSelectedDoc(c => ({ ...c, category: e.target.value }))}>
                      {CATEGORIES.filter(c => c !== 'ALL').map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>Content
                    <textarea className="input textarea" disabled={!canEdit} rows={14} value={selectedDoc.content} onChange={e => setSelectedDoc(c => ({ ...c, content: e.target.value }))} />
                  </label>
                </div>}
                {editing && canEdit && (
                  <footer className="hq-drawer-footer">
                    <Button type="button" variant="secondary" onClick={() => openDocument(null)}>Close</Button>
                    <Button type="button" variant="primary" disabled={submitting} onClick={saveSelected}>
                      {submitting ? 'Saving…' : 'Save changes'}
                    </Button>
                  </footer>
                )}
              </m.aside>
            </m.div>
          )}
        </AnimatePresence>
      </main>
    </AppShell>
  );
}
