'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, m } from 'motion/react';
import { ExternalLink, GitBranch, Network, RefreshCw, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function ContextInspector({ open, onClose, initialRepo }) {
  const [repo, setRepo] = useState(initialRepo || '');
  const [graph, setGraph] = useState(null);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');
  const active = useRef(null);
  const load = useCallback(async (targetRepo) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setGraph(null);
    setError('');
    try {
      const res = await fetch(`/api/hq/context?repo=${encodeURIComponent(targetRepo)}`, { credentials: 'include', signal: controller.signal });
      const json = await res.json();
      if (!json.success) throw new Error();
      if (!controller.signal.aborted) setGraph(json.data);
    } catch {
      if (!controller.signal.aborted) setError('Context unavailable. Check the repository name and your access.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setRepo(initialRepo || '');
    load(initialRepo || '');
    return () => active.current?.abort();
  }, [open, initialRepo, load]);

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="hq-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <m.aside
            className="hq-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Engineering Context Graph Inspector"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            onClick={e => e.stopPropagation()}
          >
            <header className="hq-drawer-header">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  ENGINEERING CONTEXT GRAPH
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 truncate text-base font-semibold text-zinc-100">
                  <Network size={16} className="shrink-0 text-[#C8F65D]" />
                  <span className="truncate">{graph ? `${graph.organization} / ${graph.repository}` : 'Context Inspector'}</span>
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button variant="ghost" size="icon" onClick={() => load(repo)} aria-label="Refresh context">
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </Button>
                <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close context inspector">
                  <X size={16} />
                </Button>
              </div>
            </header>

            <div className="hq-drawer-body space-y-4 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <input
                  aria-label="Filter repository context"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-[#0C0D10] px-3 font-mono text-xs text-zinc-100"
                  value={repo}
                  onChange={e => setRepo(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') load(repo); }}
                  placeholder="Repository name (e.g. rexillar_hq)"
                />
                <Button variant="secondary" size="sm" className="shrink-0" onClick={() => load(repo)}>Inspect</Button>
              </div>

              {error && <p role="alert">{error}</p>}
              {graph && (
                <>
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/[0.08] bg-[#101216] p-3 text-center">
                    <div>
                      <div className="text-base font-semibold text-zinc-100">{graph.counts.projects}</div>
                      <div className="font-mono text-[10px] text-zinc-500">Projects</div>
                    </div>
                    <div>
                      <div className="text-base font-semibold text-[#C8F65D]">{graph.counts.issues + graph.counts.pulls}</div>
                      <div className="font-mono text-[10px] text-zinc-500">Issues &amp; PRs</div>
                    </div>
                    <div>
                      <div className="text-base font-semibold text-zinc-100">{graph.counts.docs + graph.counts.decisions}</div>
                      <div className="font-mono text-[10px] text-zinc-500">Docs &amp; ADRs</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link href="/hq/git" onClick={onClose}>
                      <Badge tone="info"><GitBranch size={11} /> Open Git DAG</Badge>
                    </Link>
                    <Link href="/hq/architecture" onClick={onClose}>
                      <Badge tone="accent"><Network size={11} /> Architecture Map</Badge>
                    </Link>
                    <Link href="/hq/impact" onClick={onClose}>
                      <Badge tone="warning">Change Impact</Badge>
                    </Link>
                  </div>

                  <div className="space-y-2">
                    <p className="font-mono text-[10px] uppercase text-zinc-500">
                      Connected Relationships ({graph.edges.length})
                    </p>
                    {graph.edges.length ? (
                      graph.edges.slice(0, 30).map((edge, idx) => {
                        const isExternal = edge.to.href?.startsWith('http');
                        return (
                          <div
                            key={`${edge.to.type}-${edge.to.id}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0C0D10] p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] text-zinc-500">{edge.to.type}</span>
                                <Badge tone={edge.provenance === 'verified' ? 'success' : 'warning'}>
                                  {edge.provenance}
                                </Badge>
                              </div>
                              <div className="mt-1 truncate font-medium text-zinc-200">{edge.to.label}</div>
                            </div>
                            {edge.to.href && (
                              isExternal ? (
                                <a href={edge.to.href} target="_blank" rel="noreferrer" className="shrink-0 text-[#C8F65D]">
                                  <ExternalLink size={13} />
                                </a>
                              ) : (
                                <Link href={edge.to.href} onClick={onClose} className="shrink-0 font-mono text-[11px] text-[#C8F65D] hover:underline">
                                  Open
                                </Link>
                              )
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-zinc-500">No connected entities found for this repository yet.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </m.aside>
        </m.div>
      )}
    </AnimatePresence>
  );
}
