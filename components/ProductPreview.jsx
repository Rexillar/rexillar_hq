'use client';

import { useState } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m } from 'motion/react';
import {
  demoArchitectureNodes,
  demoDocsFiles,
  demoGitCommits,
  demoImpactReport,
} from '@/lib/demo-fixtures';

const STATIONS = [
  { id: 'queue', label: 'Command Queue', url: 'REXILLAR HQ / workspace' },
  { id: 'git', label: 'Git DAG', url: 'REXILLAR HQ / workspace/git' },
  { id: 'architecture', label: 'Architecture', url: 'REXILLAR HQ / workspace/architecture' },
  { id: 'impact', label: 'Change Impact', url: 'REXILLAR HQ / workspace/impact' },
  { id: 'docs', label: 'Git Docs', url: 'REXILLAR HQ / workspace/docs' },
];

const QUEUE_ISSUES = [
  {
    id: '#7',
    title: 'Require explicit workspace admission & verify RBAC',
    owner: '@mohitrajsinh',
    state: 'ready',
    repo: 'Rexillar/rexillar_hq',
    room: '# maintainers',
    summary: 'OAuth identity is decoupled from workspace admission; pending and revoked members are blocked server-side.',
  },
  {
    id: '#11',
    title: 'Git-native /docs PR publishing & path guard',
    owner: '@mohitrajsinh',
    state: 'review',
    repo: 'Rexillar/rexillar_hq',
    room: '# release',
    summary: 'Markdown drafts open branches and PRs into /docs with CODEOWNERS and path traversal protection.',
  },
  {
    id: '#4',
    title: 'Connect Change Impact Station to 7-layer graph',
    owner: 'unassigned',
    state: 'triage',
    repo: 'Rexillar/rexillar_hq',
    room: '# triage',
    summary: 'Map commit & PR diffs to affected architecture nodes, doc drift candidates, and CI checks.',
  },
];

function StationMockBody({ stationId, selectedIssue, setSelectedIssue, compact }) {
  if (stationId === 'git') {
    return (
      <div className="space-y-2 p-3 text-left text-xs">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">Rexillar/rexillar_hq · Commit DAG</span>
          <span className="rounded bg-[#C8F65D]/15 px-2 py-0.5 font-mono text-[10px] text-[#C8F65D]">48 commits</span>
        </div>
        {demoGitCommits.map((c, idx) => (
          <div key={c.sha} className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-[#0B0C10] px-2.5 py-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.lane === 0 ? 'bg-[#C8F65D]' : 'bg-sky-400'}`} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-zinc-100">{c.message}</div>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-zinc-500">
                <span>{c.branch}</span>
                <span>·</span>
                <span>{c.time}</span>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[#C8F65D]">{c.sha}</span>
          </div>
        ))}
      </div>
    );
  }

  if (stationId === 'architecture') {
    return (
      <div className="space-y-2.5 p-3 text-left text-xs">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">7-Layer Technology Stack · HEAD 2bbf119</span>
          <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">7 verified</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {demoArchitectureNodes.slice(0, compact ? 4 : 6).map(node => (
            <div key={node.id} className="rounded-lg border border-white/[0.08] bg-[#0B0C10] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#C8F65D]">{node.layer}</span>
                <span className="font-mono text-[10px] text-zinc-500">{node.version}</span>
              </div>
              <div className="mt-1 truncate font-medium text-zinc-100">{node.name}</div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">{node.evidence}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (stationId === 'impact') {
    return (
      <div className="space-y-2.5 p-3 text-left text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
          <span className="truncate font-medium text-zinc-100">{demoImpactReport.target}</span>
          <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-300">{demoImpactReport.readiness}</span>
        </div>
        <div className="space-y-1.5">
          {demoImpactReport.components.map(comp => (
            <div key={comp.name} className="rounded-lg border border-white/[0.06] bg-[#0B0C10] p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-zinc-100">{comp.name}</span>
                <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${comp.provenance === 'verified' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                  {comp.provenance}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">{comp.reason}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {demoImpactReport.docCandidates.map(doc => (
            <span key={doc} className="rounded border border-white/[0.08] bg-[#14171F] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              Doc drift: {doc}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (stationId === 'docs') {
    return (
      <div className="space-y-2 p-3 text-left text-xs">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">Git-Native /docs Governance</span>
          <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-300">PR workflow</span>
        </div>
        {demoDocsFiles.map(doc => (
          <div key={doc.path} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0B0C10] px-2.5 py-2">
            <div className="min-w-0">
              <div className="truncate font-mono text-zinc-100">{doc.path}</div>
              <div className="mt-0.5 font-mono text-[10px] text-zinc-500">Owner {doc.owner} · SHA {doc.sha}</div>
            </div>
            <span className="shrink-0 rounded border border-white/[0.1] px-2 py-0.5 font-mono text-[10px] text-[#C8F65D]">
              {doc.status}
            </span>
          </div>
        ))}
      </div>
    );
  }

  // Default: Command Queue (original interactive layout)
  return (
    <div className="preview-window">
      <aside className="preview-sidebar">
        <div className="preview-brand">R</div>
        <span>HQ</span>
        <span>GIT</span>
        <span>ARCH</span>
        <span>IMPACT</span>
      </aside>
      <section className="preview-main">
        <header>
          <div>
            <small>REXILLAR HQ / OPERATIONS</small>
            <strong>Engineering queue</strong>
          </div>
          <button type="button">Sync complete</button>
        </header>
        <div className="preview-toolbar">
          <span>Open work</span>
          <span>Rexillar/rexillar_hq</span>
          <span>Owner</span>
        </div>
        <div className="preview-list">
          {QUEUE_ISSUES.map(item => {
            const active = item.id === selectedIssue.id && !compact;
            return (
              <div
                className="preview-row"
                key={item.id}
                role={compact ? undefined : 'button'}
                tabIndex={compact ? undefined : 0}
                onClick={compact ? undefined : () => setSelectedIssue(item)}
                onKeyDown={compact ? undefined : e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedIssue(item);
                  }
                }}
                style={compact ? undefined : {
                  cursor: 'pointer',
                  background: active ? 'var(--hover)' : undefined,
                  transition: 'background 120ms ease',
                }}
              >
                <b>{item.id}</b>
                <span>{item.title}</span>
                <em>{item.owner}</em>
                <i data-state={item.state}>{item.state}</i>
              </div>
            );
          })}
        </div>
        <div className="preview-room">
          <div>
            <small>{selectedIssue.room}</small>
            <strong>Verified context linked</strong>
          </div>
          <p>{selectedIssue.summary}</p>
        </div>
      </section>
      <aside className="preview-detail">
        <AnimatePresence mode="wait">
          <m.div
            key={selectedIssue.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.2, 0, 0, 1] }}
          >
            <small>ISSUE DETAIL</small>
            <strong>{selectedIssue.id} · {selectedIssue.title}</strong>
            <p>{selectedIssue.summary}</p>
            <dl>
              <div><dt>Repository</dt><dd>{selectedIssue.repo}</dd></div>
              <div><dt>Room</dt><dd>{selectedIssue.room}</dd></div>
              <div><dt>Owner</dt><dd>{selectedIssue.owner}</dd></div>
            </dl>
          </m.div>
        </AnimatePresence>
      </aside>
    </div>
  );
}

export default function ProductPreview({ compact = false, station = 'queue' }) {
  const [activeStation, setActiveStation] = useState(station);
  const [selectedIssue, setSelectedIssue] = useState(QUEUE_ISSUES[0]);
  const currentId = compact ? station : activeStation;
  const currentMeta = STATIONS.find(s => s.id === currentId) || STATIONS[0];

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <figure
          className={`product-preview w-full max-w-full min-w-0 overflow-hidden ${compact ? 'product-preview-compact' : ''}`}
          aria-label={`REXILLAR HQ ${currentMeta.label} mock screenshot`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B0C10] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
              <span className="ml-2 rounded border border-white/[0.08] bg-[#14161B] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                {currentMeta.url}
              </span>
            </div>
            {!compact ? (
              <div className="flex flex-wrap gap-1">
                {STATIONS.map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveStation(tab.id)}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] transition ${
                      activeStation === tab.id
                        ? 'bg-[#C8F65D] font-semibold text-black'
                        : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {currentMeta.label}
              </span>
            )}
          </div>

          <AnimatePresence mode="wait">
            <m.div
              key={currentId}
              className="min-w-0 max-w-full overflow-hidden"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
            >
              <StationMockBody
                stationId={currentId}
                selectedIssue={selectedIssue}
                setSelectedIssue={setSelectedIssue}
                compact={compact}
              />
            </m.div>
          </AnimatePresence>
        </figure>
      </MotionConfig>
    </LazyMotion>
  );
}
