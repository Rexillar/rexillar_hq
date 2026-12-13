'use client';

import useWorkspaceRepo from '@/lib/use-workspace-repo';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, FileCode2, GitCommit, GitPullRequest, RefreshCw, ShieldAlert, TestTube2, BookOpen, Layers } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function ImpactStationPage() {
  const [repo, setRepo] = useWorkspaceRepo();
  const [sha, setSha] = useState('');
  const [pr, setPr] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (opts = {}) => {
    const targetRepo = opts.repo ?? repo;
    const targetSha = opts.sha || '';
    const targetPr = opts.pr || '';
    setLoading(true);
    try {
      const q = new URLSearchParams({ repo: targetRepo });
      if (targetPr) q.set('pr', targetPr);
      else if (targetSha) q.set('sha', targetSha);
      const res = await fetch(`/api/hq/impact?${q}`, { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not compute change impact.');
      setData(json.data);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load change impact.');
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    load({ repo, sha: '', pr: '' });
  }, [load, repo]);

  const report = data?.report;
  const readinessTone =
    report?.releaseReadiness === 'security-review-required'
      ? 'danger'
      : report?.releaseReadiness === 'review-required'
        ? 'warning'
        : 'success';

  return (
    <AppShell repository={data?.repoName || data?.repo || repo}>
      <main className="mx-auto w-full max-w-[1440px] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#13151A] p-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              ENGINEERING CHANGE INTELLIGENCE
            </p>
            <h1 className="mt-0.5 text-lg font-semibold text-zinc-100">Change Impact Station</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select repository"
              className="h-9 rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3 font-mono text-xs text-zinc-100"
              value={data?.repoName || data?.repo || repo}
              onChange={e => {
                const nextRepo = e.target.value;
                setRepo(nextRepo);
                setSha('');
                setPr('');
              }}
            >
              {(data?.availableRepos?.length ? data.availableRepos : [repo]).map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select
              aria-label="Select commit"
              className="h-9 max-w-[240px] rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3 font-mono text-xs text-zinc-100"
              value={sha}
              onChange={e => {
                const nextSha = e.target.value;
                setSha(nextSha);
                setPr('');
                load({ repo, sha: nextSha, pr: '' });
              }}
            >
              <option value="">Latest HEAD commit</option>
              {(data?.recentCommits || []).map(c => (
                <option key={c.sha} value={c.sha}>{c.shortSha} · {c.message}</option>
              ))}
            </select>
            {data?.openPrs?.length > 0 && (
              <select
                aria-label="Select pull request"
                className="h-9 max-w-[220px] rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3 font-mono text-xs text-zinc-100"
                value={pr}
                onChange={e => {
                  const nextPr = e.target.value;
                  setPr(nextPr);
                  setSha('');
                  load({ repo, sha: '', pr: nextPr });
                }}
              >
                <option value="">Analyze PR...</option>
                {data.openPrs.map(p => (
                  <option key={p.number} value={String(p.number)}>#{p.number} · {p.title}</option>
                ))}
              </select>
            )}
            <Button variant="secondary" size="sm" onClick={() => load()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Analyze
            </Button>
          </div>
        </div>

        {error && (
          <Card className="border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">{error}</Card>
        )}

        {data && report && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Target</div>
                <div className="mt-1 flex items-center gap-1.5 truncate text-sm font-semibold text-zinc-100">
                  {data.target.kind === 'pull_request' ? <GitPullRequest size={14} className="shrink-0 text-[#C8F65D]" /> : <GitCommit size={14} className="shrink-0 text-[#C8F65D]" />}
                  <span className="truncate">{data.target.title}</span>
                </div>
                <a href={data.target.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[#C8F65D] hover:underline">
                  View on GitHub <ExternalLink size={11} />
                </a>
              </Card>
              <Card className="p-4">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Changed Files</div>
                <div className="mt-1 text-2xl font-semibold text-zinc-100">{report.changedFiles.length}</div>
                <div className="mt-1 text-xs text-zinc-400">{report.affectedLayers.length} architecture layers</div>
              </Card>
              <Card className="p-4">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Impacted Components</div>
                <div className="mt-1 text-2xl font-semibold text-[#C8F65D]">
                  {report.directlyAffected.length} <span className="text-sm font-normal text-zinc-400">verified</span> / {report.potentiallyImpacted.length} <span className="text-sm font-normal text-zinc-400">inferred</span>
                </div>
                <div className="mt-1 text-xs text-zinc-400">Static manifest &amp; graph analysis</div>
              </Card>
              <Card className="p-4">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Release Readiness</div>
                <div className="mt-2">
                  <Badge tone={readinessTone}>{report.releaseReadiness}</Badge>
                </div>
                <div className="mt-2 text-xs text-zinc-400">
                  {report.securitySensitiveFiles.length} security-sensitive file(s)
                </div>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="space-y-4 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                    <Layers size={15} className="text-[#C8F65D]" />
                    Affected Architecture Components
                  </h2>
                  <Link href="/hq/architecture" className="font-mono text-[11px] text-[#C8F65D] hover:underline">
                    Open Architecture Map
                  </Link>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {report.affectedLayers.map(layer => (
                    <Badge key={layer} tone="info">{layer}</Badge>
                  ))}
                </div>

                <div className="space-y-2">
                  {[...report.directlyAffected, ...report.potentiallyImpacted].length ? (
                    [...report.directlyAffected, ...report.potentiallyImpacted].map(comp => (
                      <div key={`${comp.id}-${comp.relationship}`} className="rounded-lg border border-white/[0.06] bg-[#0C0D10] p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-zinc-100">{comp.name}</span>
                          <div className="flex items-center gap-1.5">
                            <Badge tone="neutral">{comp.category}</Badge>
                            <Badge tone={comp.provenance === 'verified' ? 'success' : 'warning'}>
                              {comp.provenance}
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-1.5 text-zinc-400">{comp.reason}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-zinc-500">No architecture components matched the changed files in this diff.</p>
                  )}
                </div>
              </Card>

              <div className="space-y-4">
                {report.securitySensitiveFiles.length > 0 && (
                  <Card className="space-y-2 border-rose-500/30 bg-rose-500/5 p-4">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-200">
                      <ShieldAlert size={15} />
                      Security-Sensitive Changes
                    </h2>
                    <ul className="space-y-1 font-mono text-xs text-rose-100">
                      {report.securitySensitiveFiles.map(file => (
                        <li key={file} className="truncate">{file}</li>
                      ))}
                    </ul>
                  </Card>
                )}

                <Card className="space-y-3 p-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                    <FileCode2 size={15} className="text-[#C8F65D]" />
                    Changed Files ({report.changedFiles.length})
                  </h2>
                  <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                    {report.changedFiles.map(file => (
                      <div key={file.filename} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0C0D10] px-3 py-2 text-xs">
                        <span className="min-w-0 truncate font-mono text-zinc-200">{file.filename}</span>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                          +{file.additions} / -{file.deletions}
                        </span>
                      </div>
                    ))}
                    {report.changedFiles.length === 0 && (
                      <p className="text-xs text-zinc-500">No changed files returned for this target.</p>
                    )}
                  </div>
                </Card>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Card className="space-y-2 p-4">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                      <BookOpen size={15} className="text-[#C8F65D]" />
                      Doc Review Candidates
                    </h2>
                    {report.docReviewCandidates.length ? (
                      report.docReviewCandidates.map(doc => (
                        <div key={doc.path} className="rounded border border-white/[0.06] bg-[#0C0D10] p-2 text-xs">
                          <div className="truncate font-mono text-zinc-200">{doc.path}</div>
                          <div className="mt-0.5 text-zinc-400">{doc.reason}</div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-zinc-500">No documentation drift candidates detected.</p>
                    )}
                  </Card>

                  <Card className="space-y-2 p-4">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                      <TestTube2 size={15} className="text-[#C8F65D]" />
                      Relevant Tests &amp; CI
                    </h2>
                    {report.testCandidates.map(test => (
                      <div key={test.path} className="rounded border border-white/[0.06] bg-[#0C0D10] p-2 text-xs">
                        <div className="truncate font-mono text-zinc-200">{test.path}</div>
                        <div className="mt-0.5 text-zinc-400">{test.reason}</div>
                      </div>
                    ))}
                    {data.checks.map(chk => (
                      <div key={chk.name} className="flex items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#0C0D10] p-2 text-xs">
                        <span className="truncate text-zinc-200">{chk.name}</span>
                        <Badge tone={chk.conclusion === 'success' ? 'success' : chk.conclusion === 'failure' ? 'danger' : 'neutral'}>
                          {chk.conclusion || chk.status}
                        </Badge>
                      </div>
                    ))}
                    {report.testCandidates.length === 0 && data.checks.length === 0 && (
                      <p className="text-xs text-zinc-500">No test candidates or check runs reported.</p>
                    )}
                  </Card>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
}
