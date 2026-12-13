'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { m } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Command,
  FolderKanban,
  GitPullRequest,
  Inbox,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import PublicRepositories from '@/components/PublicRepositories';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const rooms = [
  ['# triage', 'Incoming issues and ownership', '/hq/room/triage'],
  ['# release', 'Reviews and merge readiness', '/hq/room/release'],
  ['# maintainers', 'Decisions and escalations', '/hq/room/maintainers'],
  ['# contributors', 'Handoffs and available work', '/hq/room/contributors'],
];

function QueueCard({ title, subtitle, items, empty, tone = 'neutral' }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </div>
        <Badge tone={tone}>{items.length}</Badge>
      </CardHeader>
      <CardContent className="divide-y divide-white/[0.06] p-0">
        {items.length ? (
          items.slice(0, 5).map(item => (
            <a
              key={item._id}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-white/[0.03]"
            >
              <div className="min-w-0">
                <span className="font-mono text-[11px] font-semibold text-[#C8F65D]">
                  {item.repository} #{item.number}
                </span>
                <p className="mt-0.5 truncate text-[13px] font-medium text-zinc-100">{item.title}</p>
              </div>
              <Badge tone={item.assignees?.length ? 'neutral' : 'warning'} className="shrink-0">
                {item.assignees?.length ? item.assignees.join(', ') : 'needs owner'}
              </Badge>
            </a>
          ))
        ) : (
          <p className="px-5 py-6 text-xs text-zinc-500">{empty}</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function HqPage() {
  const [triage, setTriage] = useState([]);
  const [members, setMembers] = useState([]);
  const [restricted, setRestricted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/rexillar/triage', { credentials: 'include' });
      if (response.status === 403) { setRestricted(true); return; }
      const data = await response.json();
      if (!data.success) throw new Error(data.error);
      setTriage(data.data || []);
      setMembers(data.members || []);
      setError('');
    } catch (reason) {
      setError(reason.message || 'Unable to load HQ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const blocked = useMemo(
    () => triage.filter(item => /block|urgent|release/i.test([...(item.labels || []), item.recommendation?.reason || ''].join(' '))),
    [triage],
  );
  const unassigned = useMemo(() => triage.filter(item => !item.assignees?.length), [triage]);

  if (restricted) return <PublicRepositories restricted />;
  return (
    <AppShell>
      <m.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-6"
      >
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              REXILLAR HQ · ENGINEERING OPERATIONS
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Command Center</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Unified workspace for Rexillar projects, GitHub triage, team rooms, documentation, and planning.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.dispatchEvent(new CustomEvent('rexillar:open-cmdk'))}
            >
              <Command size={14} /> Quick Jump
            </Button>
            <Button variant="primary" size="sm" onClick={load} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Syncing…' : 'Refresh GitHub'}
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
              <span className="text-xs font-medium text-zinc-400">GitHub Sync Cache</span>
              <ShieldCheck size={16} className="text-[#C8F65D]" />
            </div>
            <p className="mt-2 text-lg font-semibold tracking-tight text-zinc-100">
              {loading ? 'Syncing…' : `${triage.length} open records`}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Rexillar organization repositories</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Workspace Members</span>
              <Users size={16} className="text-sky-400" />
            </div>
            <p className="mt-2 text-lg font-semibold tracking-tight text-zinc-100">
              {loading || error ? '—' : members.length}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Active contributors &amp; maintainers</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Needs Triage</span>
              <Inbox size={16} className="text-amber-400" />
            </div>
            <p className="mt-2 text-lg font-semibold tracking-tight text-zinc-100">
              {loading || error ? '—' : unassigned.length}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Unassigned GitHub issues</p>
          </Card>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { href: '/hq/projects', label: 'Projects & Boards', icon: FolderKanban, desc: 'Execution & tasks' },
            { href: '/hq/planner', label: 'Org Planner', icon: BarChart3, desc: 'Graphs & roadmap' },
            { href: '/hq/knowledge', label: 'Team docs', icon: BookOpen, desc: 'Specs & runbooks' },
            { href: '/rexillar?view=issues', label: 'Issues & PRs', icon: GitPullRequest, desc: 'GitHub triage' },
          ].map(tile => (
            <Link
              key={tile.href}
              href={tile.href}
              className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#14161B] p-4 transition hover:border-white/[0.16] hover:bg-[#191C22]"
            >
              <div>
                <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-100">
                  <tile.icon size={15} className="text-[#C8F65D]" />
                  {tile.label}
                </div>
                <p className="mt-1 text-xs text-zinc-500">{tile.desc}</p>
              </div>
              <ArrowRight size={14} className="text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-200" />
            </Link>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <QueueCard
              title="Needs triage"
              subtitle="Open repository issues without an owner"
              items={unassigned}
              empty="No unassigned synced issues."
              tone="warning"
            />
            <QueueCard
              title="Release blockers & urgent"
              subtitle="Items flagged by release or blocker labels"
              items={blocked}
              empty="No synced blocker or release labels."
              tone="danger"
            />
          </div>

          <div className="space-y-5 lg:col-span-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Operations Rooms</CardTitle>
                  <CardDescription>Scoped coordination channels</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="divide-y divide-white/[0.06] p-0">
                {rooms.map(([name, description, href]) => (
                  <Link
                    key={name}
                    href={href}
                    className="block px-5 py-3 transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="font-mono text-xs font-semibold text-zinc-100">{name}</div>
                    <p className="mt-0.5 text-xs text-zinc-500">{description}</p>
                  </Link>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Team Capacity</CardTitle>
                  <CardDescription>Current GitHub workload</CardDescription>
                </div>
                <Link href="/hq/members" className="text-xs font-medium text-[#C8F65D] hover:underline">
                  Directory
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-white/[0.06] p-0">
                {members.filter(m => m.githubLogin).length ? (
                  members
                    .filter(m => m.githubLogin)
                    .map(member => (
                      <div key={member.githubLogin} className="flex items-center gap-3 px-5 py-3">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#C8F65D]/15 font-mono text-[11px] font-bold text-[#C8F65D]">
                          {member.githubLogin.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-zinc-100">@{member.githubLogin}</div>
                          <div className="text-[11px] text-zinc-500">
                            {member.workload} open · {member.availability || 'available'}
                          </div>
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="px-5 py-5 text-xs text-zinc-500">No workspace members have synced GitHub identities yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </m.main>
    </AppShell>
  );
}
