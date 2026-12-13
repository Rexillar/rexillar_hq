'use client';

import useWorkspaceRepo from '@/lib/use-workspace-repo';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { m } from 'motion/react';
import { ExternalLink, FileCode2, FolderTree, GitBranch, GitCommitHorizontal, RefreshCw, Shield, Tag } from 'lucide-react';
import PublicRepositories from '@/components/PublicRepositories';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const LANE_COLORS = ['#818CF8', '#38BDF8', '#C8F65D', '#34D399', '#F472B6', '#FBBF24'];
const ROW_H = 52;
const LANE_W = 18;

function computeDag(commits) {
  const activeLanes = [];
  const rowBySha = new Map(commits.map((c, idx) => [c.sha, idx]));

  const nodes = commits.map((commit, row) => {
    let lane = activeLanes.indexOf(commit.sha);
    if (lane === -1) {
      const empty = activeLanes.indexOf(null);
      if (empty !== -1) {
        lane = empty;
        activeLanes[lane] = commit.sha;
      } else {
        lane = activeLanes.length;
        activeLanes.push(commit.sha);
      }
    }

    const primaryParent = commit.parents[0] || null;
    activeLanes[lane] = primaryParent;

    for (let i = 1; i < commit.parents.length; i++) {
      const parentSha = commit.parents[i];
      if (!activeLanes.includes(parentSha)) {
        const empty = activeLanes.indexOf(null);
        if (empty !== -1) activeLanes[empty] = parentSha;
        else activeLanes.push(parentSha);
      }
    }

    return { ...commit, row, lane };
  });

  const laneBySha = new Map(nodes.map(n => [n.sha, n.lane]));
  const edges = [];
  for (const node of nodes) {
    for (const pSha of node.parents) {
      const pRow = rowBySha.get(pSha);
      const pLane = laneBySha.get(pSha);
      if (pRow !== undefined && pLane !== undefined) {
        edges.push({
          id: `${node.sha}-${pSha}`,
          x1: 14 + node.lane * LANE_W,
          y1: node.row * ROW_H + ROW_H / 2,
          x2: 14 + pLane * LANE_W,
          y2: pRow * ROW_H + ROW_H / 2,
          color: LANE_COLORS[node.lane % LANE_COLORS.length],
        });
      }
    }
  }

  const maxLane = Math.max(1, ...nodes.map(n => n.lane + 1));
  return { nodes, edges, width: 28 + maxLane * LANE_W };
}

export default function GitStationPage() {
  const [data, setData] = useState(null);
  const [repo, setRepo] = useWorkspaceRepo();
  const [branch, setBranch] = useState('');
  const [tab, setTab] = useState('dag'); // dag | files | branches
  const [selectedSha, setSelectedSha] = useState('');
  const [detail, setDetail] = useState(null);
  const [treeFiles, setTreeFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileSearch, setFileSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [restricted, setRestricted] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (targetRepo, targetBranch) => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ repo: targetRepo });
      if (targetBranch) q.set('branch', targetBranch);
      const res = await fetch(`/api/hq/git?${q}`, { credentials: 'include' });
      if (res.status === 403) { setRestricted(true); return; }
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not load Git history.');
      setData(json.data);
      setBranch(json.data.branch);
      if (json.data.commits.length) {
        setSelectedSha(prev => prev || json.data.commits[0].sha);
      }
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(repo, ''); }, [load, repo]);

  useEffect(() => {
    if (!selectedSha || !data?.repoName || tab !== 'dag') return;
    let active = true;
    setLoadingDetail(true);
    fetch(`/api/hq/git/commit?repo=${encodeURIComponent(data.repoName)}&sha=${selectedSha}`, { credentials: 'include' })
      .then(r => r.json())
      .then(json => {
        if (active && json.success) setDetail(json.data);
      })
      .finally(() => { if (active) setLoadingDetail(false); });
    return () => { active = false; };
  }, [selectedSha, data?.repoName, tab]);

  useEffect(() => {
    if (tab !== 'files' || !data?.repoName) return;
    fetch(`/api/hq/git/tree?repo=${encodeURIComponent(data.repoName)}&ref=${encodeURIComponent(branch || 'HEAD')}`, { credentials: 'include' })
      .then(r => r.json())
      .then(json => {
        if (json.success) setTreeFiles(json.data.files || []);
      });
  }, [tab, data?.repoName, branch]);

  async function openFile(path) {
    setLoadingDetail(true);
    try {
      const res = await fetch(
        `/api/hq/git/tree?repo=${encodeURIComponent(repo)}&ref=${encodeURIComponent(branch || 'HEAD')}&path=${encodeURIComponent(path)}`,
        { credentials: 'include' },
      );
      const json = await res.json();
      if (json.success) setSelectedFile(json.data);
    } finally {
      setLoadingDetail(false);
    }
  }

  const dag = useMemo(() => computeDag(data?.commits || []), [data?.commits]);
  const filteredFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    return q ? treeFiles.filter(f => f.path.toLowerCase().includes(q)) : treeFiles;
  }, [treeFiles, fileSearch]);

  if (restricted) return <PublicRepositories restricted />;
  return (
    <AppShell repository={repo}>
      <main className="space-y-5">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              STATION 2 · GIT GRAPH, FILES &amp; BRANCHES
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Git Station</h1>
            <p className="mt-1 text-xs text-zinc-400">
              Deterministic commit DAG, repository file explorer, and branch protection status.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {data?.availableRepos?.length > 0 && (
              <select
                aria-label="Select repository"
                className="h-8 min-w-0 max-w-full flex-1 rounded-lg border border-white/[0.1] bg-[#14161B] px-2.5 text-xs text-zinc-100 sm:flex-none"
                value={repo}
                onChange={e => { setSelectedSha(''); setSelectedFile(null); setRepo(e.target.value); }}
              >
                {data.availableRepos.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
            {data?.branches?.length > 0 && (
              <select
                aria-label="Select branch"
                className="h-8 min-w-0 max-w-full flex-1 rounded-lg border border-white/[0.1] bg-[#14161B] px-2.5 font-mono text-xs text-zinc-100 sm:flex-none"
                value={branch}
                onChange={e => { setSelectedSha(''); setSelectedFile(null); setBranch(e.target.value); load(repo, e.target.value); }}
              >
                {data.branches.map(b => (
                  <option key={b.name} value={b.name}>{b.name}</option>
                ))}
              </select>
            )}
            <Button variant="primary" size="sm" className="shrink-0" onClick={() => load(repo, branch)} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </Button>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5">
            {[
              ['dag', 'Commit DAG', GitBranch],
              ['files', 'File Explorer', FolderTree],
              ['branches', 'Branches & Protection', Shield],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  tab === id
                    ? 'border-[#C8F65D] bg-[#C8F65D] text-[#0C0D10]'
                    : 'border-white/[0.08] bg-[#14161B] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

          {data?.tags?.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                <Tag size={12} /> Tags:
              </span>
              {data.tags.slice(0, 4).map(t => (
                <Badge key={t.name} tone="neutral">{t.name}</Badge>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {tab === 'dag' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="min-w-0 overflow-hidden lg:col-span-7">
              <CardHeader>
                <CardTitle className="flex min-w-0 items-center gap-2 truncate">
                  <GitBranch size={15} className="shrink-0 text-[#818CF8]" />
                  <span className="truncate">{data ? `${data.repository} (${data.branch})` : 'Commit DAG'}</span>
                </CardTitle>
                <Badge tone="accent" className="shrink-0">{dag.nodes.length} commits</Badge>
              </CardHeader>
              <div className="max-h-[560px] overflow-x-hidden overflow-y-auto">
                {loading && !dag.nodes.length ? (
                  <div className="space-y-2 p-4">
                    <div className="hq-skeleton" />
                    <div className="hq-skeleton" />
                  </div>
                ) : (
                  <div className="relative w-full min-w-0">
                    <svg width={Math.min(dag.width, 110)} height={dag.nodes.length * ROW_H} className="pointer-events-none absolute left-0 top-0">
                      {dag.edges.map(edge => {
                        const midY = (edge.y1 + edge.y2) / 2;
                        return (
                          <path
                            key={edge.id}
                            d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
                            fill="none"
                            stroke={edge.color}
                            strokeWidth={1.75}
                            strokeOpacity={0.75}
                          />
                        );
                      })}
                      {dag.nodes.map(node => (
                        <circle
                          key={node.sha}
                          cx={14 + node.lane * LANE_W}
                          cy={node.row * ROW_H + ROW_H / 2}
                          r={4.5}
                          fill={LANE_COLORS[node.lane % LANE_COLORS.length]}
                          stroke="#0C0D10"
                          strokeWidth={1.5}
                        />
                      ))}
                    </svg>
                    <div>
                      {dag.nodes.map(node => {
                        const active = node.sha === selectedSha;
                        return (
                          <button
                            key={node.sha}
                            type="button"
                            onClick={() => setSelectedSha(node.sha)}
                            style={{ paddingLeft: Math.min(dag.width, 110) + 6, minHeight: ROW_H }}
                            className={`flex w-full min-w-0 items-center justify-between gap-2 border-b border-white/[0.05] py-2 pr-3 text-left transition-colors ${
                              active ? 'bg-[#818CF8]/10' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] font-medium text-zinc-100">{node.headline}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                                <span className="truncate">{node.authorLogin ? `@${node.authorLogin}` : node.authorName} · {new Date(node.date).toLocaleDateString()}</span>
                                {node.branches.slice(0, 2).map(b => (
                                  <Badge key={b} tone="info" className="max-w-[140px] truncate">{b}</Badge>
                                ))}
                              </div>
                            </div>
                            <code className="shrink-0 font-mono text-[11px] text-[#C8F65D]">{node.shortSha}</code>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </Card>

            <Card className="h-fit lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GitCommitHorizontal size={15} className="text-[#C8F65D]" />
                  Commit Inspector
                </CardTitle>
                {detail && (
                  <a href={detail.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-[#C8F65D] hover:underline">
                    GitHub <ExternalLink size={12} />
                  </a>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {loadingDetail ? (
                  <div className="space-y-2"><div className="hq-skeleton" /><div className="hq-skeleton" /></div>
                ) : detail ? (
                  <m.div key={detail.sha} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                    <div>
                      <code className="font-mono text-xs text-[#818CF8]">{detail.sha}</code>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm font-medium text-zinc-100">{detail.message}</p>
                      <p className="mt-1 text-xs text-zinc-400">{detail.authorName} · {new Date(detail.date).toLocaleString()}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <Badge tone="success">+{detail.stats.additions} additions</Badge>
                      <Badge tone="danger">-{detail.stats.deletions} deletions</Badge>
                      <Badge tone="neutral">{detail.files.length} files</Badge>
                    </div>
                    <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                      {detail.files.map(file => (
                        <details key={file.filename} className="rounded-lg border border-white/[0.07] bg-[#0C0D10] p-2.5 text-xs">
                          <summary className="flex cursor-pointer items-center justify-between gap-2 font-mono text-[11px] text-zinc-200">
                            <span className="flex items-center gap-1.5 truncate"><FileCode2 size={13} className="shrink-0 text-zinc-400" />{file.filename}</span>
                            <span className="shrink-0 text-zinc-500">+{file.additions} / -{file.deletions}</span>
                          </summary>
                          {file.patch && (
                            <pre className="mt-2 overflow-x-auto border-t border-white/[0.06] pt-2 font-mono text-[10px] leading-relaxed text-zinc-400">{file.patch}</pre>
                          )}
                        </details>
                      ))}
                    </div>
                  </m.div>
                ) : (
                  <p className="py-8 text-center text-xs text-zinc-500">Select a commit in the DAG to inspect its diff and files.</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'files' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle>Repository Files</CardTitle>
                <Badge tone="neutral">{filteredFiles.length}</Badge>
              </CardHeader>
              <CardContent className="space-y-3 p-3">
                <input
                  className="h-8 w-full rounded-md border border-white/[0.1] bg-[#0C0D10] px-3 text-xs text-zinc-100 placeholder:text-zinc-500"
                  placeholder="Search files..."
                  value={fileSearch}
                  onChange={e => setFileSearch(e.target.value)}
                />
                <div className="max-h-[480px] space-y-0.5 overflow-y-auto">
                  {filteredFiles.map(f => (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => openFile(f.path)}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-[11px] transition ${
                        selectedFile?.path === f.path
                          ? 'bg-[#C8F65D]/15 text-[#C8F65D]'
                          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                      }`}
                    >
                      <FileCode2 size={12} className="shrink-0" />
                      <span className="truncate">{f.path}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle className="font-mono text-xs">{selectedFile?.path || 'Select a file to view source'}</CardTitle>
                {selectedFile?.url && (
                  <a href={selectedFile.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[#C8F65D] hover:underline">
                    GitHub <ExternalLink size={12} />
                  </a>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {selectedFile ? (
                  <pre className="max-h-[520px] overflow-auto bg-[#0C0D10] p-4 font-mono text-[11px] leading-relaxed text-zinc-200">
                    {selectedFile.content}
                  </pre>
                ) : (
                  <p className="p-8 text-center text-xs text-zinc-500">Choose any file from the tree on the left.</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'branches' && (
          <Card>
            <CardHeader>
              <CardTitle>Branches &amp; Protection</CardTitle>
              <Badge tone="neutral">{data?.branches?.length || 0} branches</Badge>
            </CardHeader>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {(data?.branches || []).map(b => (
                <div key={b.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-sm font-semibold text-zinc-100">{b.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-zinc-500">HEAD: {b.sha.slice(0, 7)}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={b.protected ? 'success' : 'warning'}>
                      {b.protected ? 'Protected' : 'Unprotected'}
                    </Badge>
                    <Button variant="secondary" size="sm" onClick={() => { setTab('dag'); setBranch(b.name); load(repo, b.name); }}>
                      Inspect DAG
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </main>
    </AppShell>
  );
}
