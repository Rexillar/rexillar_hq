'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import RepositorySelection from '@/components/RepositorySelection';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function DiagnosticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hq/integration/diagnostics', { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not load diagnostics.');
      setData(json.data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function runSync() {
    setSyncing(true);
    try {
      const res = await fetch('/api/rexillar/sync', { method: 'POST', credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Sync failed.');
      toast.success(`Synced ${json.data.records} records across ${json.data.repositories.length} repositories`);
      await load();
    } catch (err) {
      toast.error(err.message);
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              REXILLAR HQ · CONNECTIVITY
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">GitHub Integration Diagnostics</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Inspect organization repository visibility, sync health, token mode, and cached record counts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={runSync} disabled={syncing}>
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Syncing…' : 'Sync now'}
            </Button>
          </div>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {data && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Organization</span>
                <p className="mt-1.5 font-mono text-base font-semibold text-zinc-100">{data.organization}</p>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Read Mode</span>
                <p className="mt-1.5 text-sm font-semibold text-[#C8F65D]">{data.readMode}</p>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Cached Open Issues</span>
                <p className="mt-1.5 text-xl font-semibold text-zinc-100">{data.cachedCounts.issues}</p>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Cached Open PRs</span>
                <p className="mt-1.5 text-xl font-semibold text-zinc-100">{data.cachedCounts.pulls}</p>
              </Card>
            </section>

            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Discovered {data.organization} Repositories</CardTitle>
                    <CardDescription>{data.availableRepositories.length} repositories found</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {data.repositoryFetchError && (
                    <p className="m-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                      {data.repositoryFetchError}
                    </p>
                  )}
                  {data.availableRepositories.length ? (
                    <ul className="divide-y divide-white/[0.06]">
                      {data.availableRepositories.map(repo => (
                        <li key={repo.name} className="flex items-center justify-between px-5 py-3 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-medium text-zinc-200">{repo.name}</span>
                            <Badge tone={repo.private ? 'warning' : 'neutral'}>{repo.private ? 'private' : 'public'}</Badge>
                          </div>
                          <a
                            href={repo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#C8F65D] hover:underline"
                          >
                            Open GitHub <ExternalLink size={12} />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-5 py-6 text-xs text-zinc-500">No repositories discovered.</p>
                  )}
                </CardContent>
              </Card>

              <Card className="h-fit">
                <CardHeader>
                  <div>
                    <CardTitle>Sync Health</CardTitle>
                    <CardDescription>Last synchronization &amp; token status</CardDescription>
                  </div>
                  <Badge tone={data.writeCapable ? 'success' : 'neutral'}>
                    {data.writeCapable ? 'Write Enabled' : 'Read-only'}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Last synced</span>
                    <span className="font-mono text-zinc-200">
                      {data.lastSyncedAt ? new Date(data.lastSyncedAt).toLocaleString() : 'Not yet recorded'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">External write capability</span>
                    <span className="text-zinc-200">
                      {data.writeCapable ? 'Enabled' : 'Set GitHub App / token for external writes'}
                    </span>
                  </div>
                  {data.lastSyncError && (
                    <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-300">
                      {data.lastSyncError}
                    </p>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>
        )}
        <RepositorySelection />
      </main>
    </AppShell>
  );
}
