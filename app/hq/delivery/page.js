'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, RefreshCw, Rocket, XCircle } from 'lucide-react';
import useWorkspaceRepo from '@/lib/use-workspace-repo';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

function conclusionTone(value) {
  if (value === 'success') return 'success';
  if (value === 'failure' || value === 'cancelled') return 'danger';
  if (value === 'in_progress' || value === 'queued') return 'warning';
  return 'neutral';
}

export default function DeliveryStationPage() {
  const [data, setData] = useState(null);
  const [repo, setRepo] = useWorkspaceRepo();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (targetRepo = repo) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hq/delivery?repo=${encodeURIComponent(targetRepo)}`, { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not load delivery status.');
      setData(json.data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => { load(repo); }, [repo, load]);

  const passing = (data?.runs || []).filter(r => r.conclusion === 'success').length;
  const failing = (data?.runs || []).filter(r => r.conclusion === 'failure').length;

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              STATION 5 · CI/CD &amp; RELEASES
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Delivery Station</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Live GitHub Actions workflow runs, build health, and release history.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {data?.availableRepos?.length > 0 && (
              <select
                aria-label="Select repository"
                className="h-8 rounded-lg border border-white/[0.1] bg-[#14161B] px-2.5 text-xs text-zinc-100"
                value={data?.repoName || data?.repo || repo}
                onChange={e => setRepo(e.target.value)}
              >
                {data.availableRepos.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
            <Button variant="primary" size="sm" onClick={() => load(repo)} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </Button>
          </div>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Passing Runs</span>
              <CheckCircle2 size={15} className="text-emerald-400" />
            </div>
            <p className="mt-2 text-xl font-semibold text-zinc-100">{passing}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Failed Runs</span>
              <XCircle size={15} className="text-red-400" />
            </div>
            <p className="mt-2 text-xl font-semibold text-zinc-100">{failing}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Published Releases</span>
              <Rocket size={15} className="text-[#C8F65D]" />
            </div>
            <p className="mt-2 text-xl font-semibold text-zinc-100">{data?.releases?.length || 0}</p>
          </Card>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>GitHub Actions Workflows</CardTitle>
                <CardDescription>Recent CI/CD runs for {data?.repository || repo}</CardDescription>
              </div>
              <Badge tone="neutral">{data?.runs?.length || 0}</Badge>
            </CardHeader>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {loading && !data ? (
                <div className="space-y-2 p-4">
                  <div className="hq-skeleton" />
                  <div className="hq-skeleton" />
                </div>
              ) : data?.runs?.length ? (
                data.runs.map(run => (
                  <a
                    key={run.id}
                    href={run.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-zinc-100">{run.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {run.branch} · {run.sha} · {run.event}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={conclusionTone(run.conclusion)}>{run.conclusion}</Badge>
                      <ExternalLink size={12} className="text-zinc-500" />
                    </div>
                  </a>
                ))
              ) : (
                <p className="px-5 py-8 text-center text-xs text-zinc-500">
                  No GitHub Actions workflow runs found for this repository.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="h-fit lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Releases</CardTitle>
                <CardDescription>Published tags and changelogs</CardDescription>
              </div>
              <Badge tone="accent">{data?.releases?.length || 0}</Badge>
            </CardHeader>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {data?.releases?.length ? (
                data.releases.map(rel => (
                  <a
                    key={rel.id}
                    href={rel.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-zinc-100">{rel.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {rel.tagName} · {new Date(rel.publishedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <Badge tone={rel.prerelease ? 'warning' : 'success'}>
                      {rel.prerelease ? 'Pre-release' : 'Release'}
                    </Badge>
                  </a>
                ))
              ) : (
                <p className="px-5 py-8 text-center text-xs text-zinc-500">
                  No GitHub releases published for this repository yet.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </AppShell>
  );
}
