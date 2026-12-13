'use client';

import useWorkspaceRepo from '@/lib/use-workspace-repo';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import ELK from 'elkjs/lib/elk.bundled.js';
import { toPng, toSvg } from 'html-to-image';
import { AnimatePresence, m } from 'motion/react';
import { Camera, Download, ExternalLink, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const MODES = [
  ['tech-stack', 'Technology Stack'],
  ['system', 'System Architecture'],
  ['dependency', 'Dependency Map'],
  ['code', 'Repository Code Map'],
  ['impact', 'Change Impact Map'],
];

const GROUP_COLORS = {
  Client: '#818CF8',
  Backend: '#38BDF8',
  Data: '#34D399',
  Infrastructure: '#FBBF24',
  Delivery: '#C8F65D',
  'Third-party services': '#F472B6',
  Observability: '#A78BFA',
};

const elk = new ELK();

async function layoutEraserGraph(rawNodes, rawEdges, groups, highlightedNodeId) {
  const activeGroups = groups.filter(g => rawNodes.some(n => n.category === g));

  const connectedIds = new Set();
  const connectedEdgeIds = new Set();
  if (highlightedNodeId) {
    connectedIds.add(highlightedNodeId);
    for (const e of rawEdges) {
      if (e.source === highlightedNodeId || e.target === highlightedNodeId) {
        connectedIds.add(e.source);
        connectedIds.add(e.target);
        connectedEdgeIds.add(e.id);
      }
    }
  }

  const elkChildren = activeGroups.map(groupName => {
    const groupNodes = rawNodes.filter(n => n.category === groupName);
    return {
      id: `group:${groupName}`,
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.padding': '[top=40,left=16,bottom=16,right=16]',
        'elk.spacing.nodeNode': '18',
      },
      children: groupNodes.map(n => ({ id: n.id, width: 224, height: 74 })),
    };
  });

  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': '42',
      'elk.layered.spacing.nodeNodeBetweenLayers': '72',
    },
    children: elkChildren,
    edges: rawEdges.map(e => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  };

  const laidOut = await elk.layout(graph);
  const flowNodes = [];

  for (const groupBox of laidOut.children || []) {
    const groupName = groupBox.id.replace('group:', '');
    const color = GROUP_COLORS[groupName] || '#C8F65D';

    flowNodes.push({
      id: groupBox.id,
      type: 'group',
      position: { x: groupBox.x || 0, y: groupBox.y || 0 },
      data: { label: groupName, isGroup: true },
      style: {
        width: groupBox.width || 260,
        height: groupBox.height || 140,
        borderRadius: 14,
        border: `1px dashed ${color}55`,
        background: `${color}08`,
        padding: 8,
      },
    });

    for (const child of groupBox.children || []) {
      const meta = rawNodes.find(n => n.id === child.id);
      if (!meta) continue;
      const dimmed = Boolean(highlightedNodeId && !connectedIds.has(meta.id));

      flowNodes.push({
        id: meta.id,
        parentId: groupBox.id,
        extent: 'parent',
        position: { x: child.x || 16, y: child.y || 40 },
        data: {
          ...meta,
          label: (
            <div className="text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase" style={{ color }}>
                  {meta.category}
                </span>
                <span className="font-mono text-[10px] text-zinc-500">{meta.version}</span>
              </div>
              <div className="mt-1 truncate text-xs font-semibold text-zinc-100">{meta.name}</div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">{meta.evidencePath}</div>
            </div>
          ),
        },
        style: {
          width: 224,
          padding: '10px 12px',
          borderRadius: 10,
          background: '#14161B',
          border: `1px solid ${highlightedNodeId === meta.id ? color : `${color}55`}`,
          boxShadow: highlightedNodeId === meta.id ? `0 0 0 2px ${color}40, 0 10px 28px rgba(0,0,0,0.5)` : '0 8px 24px rgba(0,0,0,0.45)',
          color: '#F4F4F5',
          opacity: dimmed ? 0.25 : 1,
          transition: 'opacity 150ms ease, border-color 150ms ease',
        },
      });
    }
  }

  const flowEdges = rawEdges.map(e => {
    const isHot = highlightedNodeId && connectedEdgeIds.has(e.id);
    const dimmed = Boolean(highlightedNodeId && !isHot);
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      animated: !dimmed,
      style: {
        stroke: isHot ? '#C8F65D' : 'rgba(255,255,255,0.28)',
        strokeWidth: isHot ? 2 : 1.25,
        opacity: dimmed ? 0.15 : 1,
      },
      labelStyle: { fill: isHot ? '#C8F65D' : '#A1A1AA', fontSize: 10, fontFamily: 'var(--font-mono)' },
      labelBgStyle: { fill: '#0C0D10', fillOpacity: 0.85 },
    };
  });

  return { flowNodes, flowEdges };
}

export default function ArchitectureExplorerPage() {
  const flowWrapperRef = useRef(null);
  const [graphData, setGraphData] = useState(null);
  const [repo, setRepo] = useWorkspaceRepo();
  const [mode, setMode] = useState('tech-stack');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedNode, setSelectedNode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingSnap, setSavingSnap] = useState(false);
  const [error, setError] = useState('');

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const load = useCallback(async (targetRepo = repo, targetMode = mode) => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ repo: targetRepo, mode: targetMode });
      const res = await fetch(`/api/hq/architecture?${q}`, { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not scan repository.');
      setGraphData(json.data);
      setGroupFilter('ALL');
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [repo, mode]);

  useEffect(() => { load(repo, mode); }, [repo, mode, load]);

  const filteredRawNodes = useMemo(() => {
    if (!graphData) return [];
    const q = search.trim().toLowerCase();
    return graphData.nodes.filter(n => {
      if (groupFilter !== 'ALL' && n.category !== groupFilter) return false;
      if (!q) return true;
      return n.name.toLowerCase().includes(q) || n.category.toLowerCase().includes(q) || n.evidencePath.toLowerCase().includes(q);
    });
  }, [graphData, groupFilter, search]);

  useEffect(() => {
    if (!graphData) return;
    const nodeIds = new Set(filteredRawNodes.map(n => n.id));
    const filteredEdges = graphData.edges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target));
    layoutEraserGraph(filteredRawNodes, filteredEdges, graphData.groups, selectedNode?.id || null).then(({ flowNodes, flowEdges }) => {
      setNodes(flowNodes);
      setEdges(flowEdges);
    });
  }, [graphData, filteredRawNodes, selectedNode?.id, setNodes, setEdges]);

  function exportJson() {
    if (!graphData) return;
    const blob = new Blob([JSON.stringify(graphData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${graphData.repoName}-${mode}-${graphData.commitSha}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportImage(format) {
    if (!flowWrapperRef.current || !graphData) return;
    try {
      const dataUrl = format === 'svg'
        ? await toSvg(flowWrapperRef.current, { backgroundColor: '#0B0D12' })
        : await toPng(flowWrapperRef.current, { backgroundColor: '#0B0D12', pixelRatio: 2 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${graphData.repoName}-${mode}-${graphData.commitSha}.${format}`;
      a.click();
      toast.success(`Exported ${format.toUpperCase()}`);
    } catch {
      toast.error(`Could not export ${format.toUpperCase()}`);
    }
  }

  async function saveSnapshot() {
    if (!graphData) return;
    setSavingSnap(true);
    try {
      const res = await fetch('/api/hq/architecture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          repository: graphData.repository,
          commitSha: graphData.commitSha,
          mode,
          nodes: graphData.nodes,
          edges: graphData.edges,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      toast.success(`Snapshot saved @ ${graphData.commitSha}`);
      await load(repo, mode);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingSnap(false);
    }
  }

  return (
    <AppShell repository={graphData?.repoName || repo}>
      <main className="flex h-[calc(100dvh-148px)] flex-col gap-2.5 overflow-hidden md:h-[calc(100dvh-108px)]">
        {/* Compact single-bar header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">
              Architecture
            </h1>
            {graphData && (
              <span className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
                {graphData.repository} @ {graphData.commitSha}
              </span>
            )}
          </div>

          <div className="flex flex-1 items-center justify-end gap-1.5 sm:flex-none">
            {graphData?.availableRepos?.length > 0 && (
              <select
                aria-label="Select repository"
                className="h-8 max-w-[130px] rounded-lg border border-white/[0.1] bg-[#14161B] px-2 text-xs text-zinc-100 sm:max-w-none"
                value={graphData?.repoName || repo}
                onChange={e => { setSelectedNode(null); setRepo(e.target.value); }}
              >
                {graphData.availableRepos.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}

            {/* Mobile: compact mode dropdown */}
            <select
              aria-label="Graph mode"
              className="h-8 max-w-[135px] rounded-lg border border-white/[0.1] bg-[#14161B] px-2 text-xs text-zinc-100 md:hidden"
              value={mode}
              onChange={e => { setSelectedNode(null); setMode(e.target.value); }}
            >
              {MODES.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>

            <Button variant="secondary" size="sm" className="hidden sm:inline-flex" onClick={saveSnapshot} disabled={!graphData || savingSnap}>
              <Camera size={13} /> {savingSnap ? 'Saving…' : 'Snapshot'}
            </Button>
            <Button variant="secondary" size="sm" className="hidden md:inline-flex" onClick={() => exportImage('png')} disabled={!graphData}>
              <Download size={13} /> PNG
            </Button>
            <Button variant="secondary" size="sm" className="hidden md:inline-flex" onClick={exportJson} disabled={!graphData}>
              JSON
            </Button>
            <Button variant="primary" size="sm" onClick={() => load(repo, mode)} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Rescan</span>
            </Button>
          </div>
        </header>

        {/* Desktop-only mode tabs & filters so mobile stays 100% clean canvas */}
        <div className="hidden shrink-0 items-center justify-between gap-3 md:flex">
          <div className="flex gap-1.5">
            {MODES.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setSelectedNode(null); setMode(id); }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  mode === id
                    ? 'border-[#818CF8] bg-[#818CF8]/15 text-[#818CF8]'
                    : 'border-white/[0.08] bg-[#14161B] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-44">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                className="h-7 w-full rounded-lg border border-white/[0.1] bg-[#14161B] pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#C8F65D]"
                placeholder="Filter nodes..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter layer"
              className="h-7 rounded-lg border border-white/[0.1] bg-[#14161B] px-2 text-xs text-zinc-200"
              value={groupFilter}
              onChange={e => setGroupFilter(e.target.value)}
            >
              {['ALL', ...(graphData?.groups || [])].map(g => (
                <option key={g} value={g}>{g === 'ALL' ? 'All layers' : g}</option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div role="alert" className="shrink-0 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <div ref={flowWrapperRef} className="min-h-0 flex-1 w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0D12]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_, node) => {
              if (!node.data?.isGroup) setSelectedNode(node.data);
            }}
            onPaneClick={() => setSelectedNode(null)}
            fitView
            colorMode="dark"
          >
            <Background color="rgba(255,255,255,0.06)" gap={20} />
            <Controls />
            {isDesktop && (
              <MiniMap
                nodeColor={n => GROUP_COLORS[n.data?.category] || '#C8F65D'}
                maskColor="rgba(12, 13, 16, 0.75)"
                style={{ background: '#14161B', border: '1px solid rgba(255,255,255,0.1)' }}
              />
            )}
          </ReactFlow>
        </div>

        <AnimatePresence>
          {selectedNode && (
            <m.div
              className="hq-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedNode(null)}
            >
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
                    <Badge tone="accent">{selectedNode.category}</Badge>
                    <h2 className="mt-2 text-base font-semibold text-zinc-100">{selectedNode.name}</h2>
                  </div>
                  <button type="button" className="btn btn-ghost" aria-label="Close" onClick={() => setSelectedNode(null)}>
                    <X size={18} />
                  </button>
                </header>
                <div className="hq-drawer-body space-y-4 text-xs">
                  <div>
                    <p className="font-mono text-[10px] uppercase text-zinc-500">Role</p>
                    <p className="mt-1 text-sm text-zinc-200">{selectedNode.roleDescription}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/[0.08] bg-[#101216] p-3">
                    <div>
                      <p className="font-mono text-[10px] uppercase text-zinc-500">Version</p>
                      <p className="mt-1 font-mono text-zinc-100">{selectedNode.version}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-zinc-500">Confidence</p>
                      <p className="mt-1 font-mono text-[#C8F65D]">{selectedNode.confidence}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-zinc-500">Commit SHA</p>
                      <p className="mt-1 font-mono text-zinc-100">{selectedNode.commitSha}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-zinc-500">Evidence File</p>
                      <p className="mt-1 truncate font-mono text-zinc-100">{selectedNode.evidencePath}</p>
                    </div>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase text-zinc-500">Manifest Declaration</p>
                    <pre className="mt-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0C0D10] p-3 font-mono text-[11px] text-zinc-300">
                      {selectedNode.manifestDeclaration}
                    </pre>
                  </div>
                  <a
                    href={selectedNode.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#C8F65D] hover:underline"
                  >
                    Inspect source on GitHub <ExternalLink size={13} />
                  </a>
                </div>
              </m.aside>
            </m.div>
          )}
        </AnimatePresence>
      </main>
    </AppShell>
  );
}
