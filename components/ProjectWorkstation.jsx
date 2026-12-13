'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { m } from 'motion/react';
import { ArrowLeft, ExternalLink, Kanban, RefreshCw } from 'lucide-react';
import AppShell from '@/components/AppShell';
import ProjectTaskPanel from '@/components/ProjectTaskPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const labels = {
  PROPOSED: 'Proposed',
  PLANNED: 'Planned',
  ACTIVE: 'Active',
  ON_HOLD: 'On hold',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
  ON_TRACK: 'On track',
  AT_RISK: 'At risk',
  BLOCKED: 'Blocked',
  UNKNOWN: 'Unknown',
};

function healthTone(health) {
  if (health === 'ON_TRACK') return 'success';
  if (health === 'AT_RISK') return 'warning';
  if (health === 'BLOCKED') return 'danger';
  return 'neutral';
}

export default function ProjectWorkstation({ projectId }) {
  const [canClaim, setCanClaim] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/hq/projects/${projectId}`, { credentials: 'include' });
      const result = await response.json();
      if (!result.success) throw new Error(result.error || 'Could not load project.');
      setProject(result.data);
      setCanClaim(Boolean(result.canClaim));
      setError('');
    } catch (reason) {
      setError(reason.message || 'Could not load project.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  async function claim() {
    setClaiming(true);
    setClaimError('');
    try {
      const response = await fetch('/api/hq/projects/' + projectId, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignToMe: true }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      setProject(result.data);
      setCanClaim(false);
    } catch (reason) {
      setClaimError(reason.message || 'Could not assign this project.');
    } finally {
      setClaiming(false);
    }
  }

  return (
    <AppShell>
      <main className="space-y-6">
        <Link href="/hq/projects" className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100">
          <ArrowLeft size={14} /> Back to Projects
        </Link>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading && !project && (
          <div className="space-y-3">
            <div className="hq-skeleton" style={{ height: 76 }} />
            <div className="hq-skeleton" style={{ height: 76 }} />
          </div>
        )}

        {project && (
          <m.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C8F65D]">
                  {project.identifier} · ORGANIZATION PROJECT
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">{project.name}</h1>
                <p className="mt-1 max-w-2xl text-sm text-zinc-400">
                  {project.description || 'No project objective has been recorded yet.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/hq/projects/${project._id}/board`}>
                  <Button variant="primary" size="sm">
                    <Kanban size={14} /> Open Board
                  </Button>
                </Link>
                <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
                </Button>
              </div>
            </header>

            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Status</span>
                <div className="mt-2"><Badge tone="neutral">{labels[project.status]}</Badge></div>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Health</span>
                <div className="mt-2"><Badge tone={healthTone(project.health)}>{labels[project.health]}</Badge></div>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Owner</span>
                <p className="mt-2 font-mono text-sm font-semibold text-zinc-100">
                  {project.ownerGithubLogin ? `@${project.ownerGithubLogin}` : 'Unassigned'}
                </p>
                {canClaim && <Button size="sm" variant="secondary" disabled={claiming} onClick={claim}>
                  {claiming ? 'Assigning…' : 'Assign to me'}
                </Button>}
                {claimError && <p role="alert" className="text-sm">{claimError}</p>}
              </Card>
              <Card className="p-4">
                <span className="text-xs text-zinc-400">Target Date</span>
                <p className="mt-2 text-sm font-semibold text-zinc-100">
                  {project.targetDate ? new Date(project.targetDate).toLocaleDateString() : 'Not set'}
                </p>
              </Card>
            </section>

            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Linked Repositories</CardTitle>
                    <CardDescription>Engineering context on GitHub</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {project.repositoryNames?.length ? (
                    <ul className="divide-y divide-white/[0.06]">
                      {project.repositoryNames.map(repository => (
                        <li key={repository} className="flex items-center justify-between px-5 py-3 text-xs">
                          <span className="font-mono font-medium text-zinc-200">{repository}</span>
                          <a
                            href={`https://github.com/Rexillar/${repository}`}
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
                    <p className="px-5 py-6 text-xs text-zinc-500">
                      No selected repositories are linked to this project yet.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Operational Context</CardTitle>
                    <CardDescription>Internal coordination &amp; decisions</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs leading-relaxed text-zinc-400">
                    Use dedicated internal rooms and decision records for handoffs while GitHub remains the source of truth for repository activity.
                  </p>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold">
                    <Link href="/hq/room/maintainers" className="text-[#C8F65D] hover:underline">
                      Open maintainers room →
                    </Link>
                    <Link href="/hq/decisions" className="text-zinc-300 hover:text-zinc-100">
                      Engineering decisions →
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </section>

            <ProjectTaskPanel projectId={project._id} />
          </m.div>
        )}
      </main>
    </AppShell>
  );
}
