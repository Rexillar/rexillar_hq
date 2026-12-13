'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import WorkspaceLoading from '@/components/WorkspaceLoading';
import WorkspaceReadBoundary from '@/components/WorkspaceReadBoundary';
import PublicRepositories from '@/components/PublicRepositories';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const views = { team: 'Team Today', mywork: 'My Work', issues: 'Issues & PRs' };

export default function OpenThreadPage() {
  return (
    <Suspense fallback={<WorkspaceLoading title="My Work"/>}>
      <WorkspaceEntry />
    </Suspense>
  );
}

function WorkspaceEntry() {
  const params = useSearchParams();
  return Object.hasOwn(views, params.get('view')) ? <WorkspaceReadBoundary publicSection={params.get('view') === 'mywork' ? 'assignments' : params.get('view')}><OpenThreadView /></WorkspaceReadBoundary> : <PublicRepositories />;
}

function OpenThreadView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get('view');
  const view = Object.hasOwn(views, requested) ? requested : 'mywork';

  function setView(nextView) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', nextView);
    router.replace(`/rexillar?${params}`, { scroll: false });
  }

  const [queue, setQueue] = useState({ data: [], members: [] });
  const [mine, setMine] = useState({ issues: [], reviews: [], status: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [q, mData] = await Promise.all([
        fetch('/api/rexillar/triage').then(r => r.json()),
        view === 'mywork' ? fetch('/api/rexillar/my-work').then(r => r.json()) : null,
      ]);
      if (!q.success) throw new Error(q.error);
      setQueue(q);
      if (mData && !mData.success) throw new Error(mData.error);
      if (mData?.success) setMine(mData.data);
      setError('');
      return q;
    } catch (e) {
      setQueue({ data: [], members: [] });
      setMine({ issues: [], reviews: [], status: '' });
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => { load(); }, [load]);

  async function sync() {
    setSyncing(true);
    try {
      const r = await fetch('/api/rexillar/sync', { method: 'POST' });
      const j = await r.json();
      if (!j.success) {
        toast.error(j.error);
        setError(j.error);
        return;
      }
      const refreshed = await load();
      if (!refreshed) return;
      if (j.data?.failedRepositories?.length) toast.warning('Some repositories could not sync. Showing available work.');
      else toast.success('GitHub refreshed · ' + refreshed.data.length + ' open items visible');
    } catch {
      setError('Unable to refresh GitHub. Please retry.');
    } finally {
      setSyncing(false);
    }
  }

  async function assign(record, assignee) {
    if (!window.confirm(`Assign ${record.repository} #${record.number} to ${assignee}? GitHub will be updated.`)) return;
    const r = await fetch('/api/rexillar/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repository: record.repository, issueNumber: record.number, assignee }),
    });
    const j = await r.json();
    if (!j.success) {
      toast.error(`GitHub rejected assignment: ${j.error}`);
      setError(`GitHub rejected the assignment. Owner unchanged: ${j.error}`);
      return;
    }
    toast.success(`Assigned #${record.number} to @${assignee}`);
    load();
  }

  const records = queue.data || [];
  const team = records.filter(r => r.kind === 'issue' && (!r.assignees?.length || r.labels?.some(l => /block|urgent|release/i.test(l))));
  const repos = [...new Set(records.map(r => r.repository))];
  const displayed = view === 'mywork'
    ? [
        ...mine.issues.map(r => ({ ...r, recommendation: { reason: 'Assigned issue' } })),
        ...mine.reviews.map(r => ({ ...r, recommendation: { reason: 'Review requested' } })),
      ]
    : view === 'team' ? team : records;

  const canSync = ['ADMIN', 'MAINTAINER'].includes(queue.role);
  const emptyHint = queue.readableCount === 0
    ? 'No readable repositories. Ask a maintainer to check repository selection and your GitHub access.'
    : queue.sync === 'failed' ? 'GitHub sync failed. Try refreshing again shortly.'
    : view === 'mywork' ? (mine.status && mine.status !== 'cached' ? mine.status : 'No assigned issues or review requests. Check Issues & PRs for team work.')
    : view === 'team' ? 'No issues need triage right now.'
    : 'No open issues or pull requests in the repositories you can read.';

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              OPEN THREAD · REXILLAR
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">{views[view]}</h1>
            <p className="mt-1 text-sm text-zinc-400">
              {view === 'team'
                ? 'Unassigned priority work, blockers, and reviews.'
                : view === 'mywork'
                  ? 'Your assigned issues, reviews, and blockers.'
                  : 'Cross-repository GitHub work with transparent triage.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {view === 'issues' && ['ADMIN', 'MAINTAINER'].includes(queue.role) && (
              <Button variant="secondary" size="sm" onClick={() => setCreating(v => !v)}>
                <Plus size={14} /> Create issue
              </Button>
            )}
            {canSync && <Button variant="primary" size="sm" onClick={sync} disabled={syncing}>
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing…' : 'Refresh GitHub'}
            </Button>}
          </div>
        </header>


        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {creating && <CreateIssue repos={repos} done={() => { setCreating(false); load(); }} fail={setError} />}

        {error ? <Button onClick={load}>Retry</Button> : loading ? (
          <div className="space-y-2">
            <div className="hq-skeleton" style={{ height: 64 }} />
            <div className="hq-skeleton" style={{ height: 64 }} />
          </div>
        ) : (
          <Queue
            currentLogin={queue.currentLogin}
            records={displayed}
            members={view === 'mywork' || !['ADMIN', 'MAINTAINER', 'MENTOR'].includes(queue.role) ? [] : queue.members || []}
            assign={assign}
            empty={emptyHint}
            onViewAll={view === 'mywork' && records.length ? () => setView('issues') : null}
          />
        )}
      </main>
    </AppShell>
  );
}

function Queue({ currentLogin, records, members, assign, empty, onViewAll }) {
  if (!records.length) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-base font-semibold text-zinc-100">No matching GitHub work</h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-zinc-400">{empty}</p>
        {onViewAll && (
          <Button variant="secondary" size="sm" className="mt-4" onClick={onViewAll}>
            View all Rexillar Issues &amp; PRs
          </Button>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="divide-y divide-white/[0.06] p-0">
        {records.map(r => (
          <div key={r._id} className="p-4 transition-colors hover:bg-white/[0.02]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-100 hover:text-[#C8F65D]"
                >
                  <span className="font-mono text-xs text-[#C8F65D]">{r.repository} #{r.number}</span>
                  <span>· {r.title}</span>
                  <ExternalLink size={12} className="shrink-0 text-zinc-500" />
                </a>
                <p className="mt-1 text-xs text-zinc-400">
                  {r.recommendation?.reason || 'GitHub work'} · owner: {r.assignees?.join(', ') || 'unassigned'}
                </p>
              </div>
              <Badge tone={r.assignees?.length ? 'success' : 'warning'}>
                {r.assignees?.length ? r.assignees.join(', ') : 'Unassigned'}
              </Badge>
            </div>
            {!r.assignees?.length && members.some(m => m.githubLogin) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {members.filter(m => m.githubLogin).map(m => (
                  <Button
                    key={m.githubLogin}
                    variant="secondary"
                    size="sm"
                    title={`Skills: ${m.skills?.join(', ') || 'unknown'}; availability: ${m.availability || 'unknown'}; workload: ${m.workload}`}
                    onClick={() => assign(r, m.githubLogin)}
                  >
                    {m.githubLogin.toLowerCase() === currentLogin?.toLowerCase() ? 'Assign to me' : 'Assign @' + m.githubLogin} · {m.workload} open
                  </Button>
                ))}
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function CreateIssue({ repos, done, fail }) {
  const [form, setForm] = useState({ repository: repos[0] || '', title: '', body: '' });

  async function submit(e) {
    e.preventDefault();
    const r = await fetch('/api/rexillar/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const j = await r.json();
    if (!j.success) {
      toast.error(j.error);
      fail(j.error);
      return;
    }
    toast.success('GitHub issue created');
    done();
  }

  return (
    <Card className="p-5">
      <form onSubmit={submit} className="space-y-3">
        <select
          className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0C0D10] px-3 text-xs text-zinc-100"
          required
          value={form.repository}
          onChange={e => setForm({ ...form, repository: e.target.value })}
        >
          <option value="">Select repository</option>
          {repos.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <input
          className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0C0D10] px-3 text-sm text-zinc-100 placeholder:text-zinc-500"
          required
          placeholder="Issue title"
          value={form.title}
          onChange={e => setForm({ ...form, title: e.target.value })}
        />
        <textarea
          className="w-full rounded-lg border border-white/[0.1] bg-[#0C0D10] p-3 text-sm text-zinc-100 placeholder:text-zinc-500"
          rows={3}
          placeholder="Outcome and acceptance criteria"
          value={form.body}
          onChange={e => setForm({ ...form, body: e.target.value })}
        />
        <Button type="submit" variant="primary" size="sm">Create GitHub issue</Button>
      </form>
    </Card>
  );
}
