'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { m } from 'motion/react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const COLUMNS = [
  { key: 'BACKLOG', label: 'Backlog', tone: 'neutral' },
  { key: 'TODO', label: 'Todo', tone: 'info' },
  { key: 'IN_PROGRESS', label: 'In Progress', tone: 'accent' },
  { key: 'IN_REVIEW', label: 'In Review', tone: 'accent' },
  { key: 'BLOCKED', label: 'Blocked', tone: 'danger' },
  { key: 'DONE', label: 'Done', tone: 'success' },
];

export default function ProjectBoardPage({ params }) {
  const projectId = params.id;
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blocking, setBlocking] = useState(null);
  const [moving, setMoving] = useState(false);

  const canManage = role === 'ADMIN' || role === 'MAINTAINER';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [projRes, tasksRes] = await Promise.all([
        fetch(`/api/hq/projects/${projectId}`, { credentials: 'include' }).then(r => r.json()),
        fetch(`/api/hq/projects/${projectId}/tasks`, { credentials: 'include' }).then(r => r.json()),
      ]);
      if (!projRes.success) throw new Error(projRes.error || 'Could not load project.');
      if (!tasksRes.success) throw new Error(tasksRes.error || 'Could not load tasks.');
      setProject(projRes.data);
      setTasks(tasksRes.data || []);
      setRole(tasksRes.member?.role || '');
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load board.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const focusTask = () => {
      const hash = location.hash;
      if (!/^#task-[a-f0-9]{24}$/i.test(hash)) return;
      const task = document.getElementById(hash.slice(1));
      task?.focus({ preventScroll: true });
      task?.scrollIntoView({ block: 'center', inline: 'center' });
    };
    focusTask();
    window.addEventListener('hashchange', focusTask);
    return () => window.removeEventListener('hashchange', focusTask);
  }, [tasks]);

  async function moveTask(task, nextStatus, blockedReason = '') {
    const taskId = task._id;
    if (nextStatus === 'BLOCKED' && !blockedReason.trim()) {
      setBlocking(taskId);
      return;
    }
    setMoving(true);
    setBlocking(null);
    setTasks(curr => curr.map(t => (t._id === taskId ? { ...t, status: nextStatus, blockedReason } : t)));
    try {
      const res = await fetch(`/api/hq/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: nextStatus, blockedReason, updatedAt: task.updatedAt }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Status update failed.');
      setTasks(curr => curr.map(t => (t._id === taskId ? json.data : t)));
      toast.success(`Moved to ${COLUMNS.find(c => c.key === nextStatus)?.label || nextStatus}`);
    } catch (err) {
      setTasks(curr => curr.map(t => t._id === taskId ? task : t));
      toast.error(err.message || 'Could not update status. Rolled back.');
    } finally {
      setMoving(false);
    }
  }

  return (
    <AppShell>
      <main className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <Link href={`/hq/projects/${projectId}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100">
            <ArrowLeft size={14} /> {project ? project.name : 'Project overview'}
          </Link>
          <Button variant="secondary" size="sm" onClick={load} disabled={loading || moving}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </Button>
        </div>

        <header className="border-b border-white/[0.07] pb-4">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C8F65D]">
            {project?.identifier || 'PROJECT'} · KANBAN BOARD
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">
            {project ? `${project.name} Board` : 'Project Board'}
          </h1>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading && !tasks.length ? (
          <div className="hq-skeleton" style={{ height: 180 }} />
        ) : (
          <div className="overflow-x-auto pb-4">
            <div className="grid min-w-[1320px] grid-cols-6 gap-3">
              {COLUMNS.map(col => {
                const colTasks = tasks.filter(t => t.status === col.key);
                return (
                  <Card key={col.key} className="flex min-h-[380px] flex-col" aria-label={col.label}>
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-3">
                      <span className="text-xs font-semibold text-zinc-200">{col.label}</span>
                      <Badge tone={col.tone}>{colTasks.length}</Badge>
                    </div>
                    <div className="flex-1 space-y-2.5 p-2.5">
                      {colTasks.map(task => (
                        <m.article
                          key={task._id}
                          id={'task-' + task._id}
                          tabIndex={-1}
                          layout
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.14 }}
                          className="rounded-lg border border-white/[0.08] bg-[#0C0D10] p-3 text-xs transition hover:border-white/[0.16]"
                        >
                          <div className="font-medium leading-snug text-zinc-100">{task.title}</div>
                          <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-zinc-500">
                            <span>{task.priority?.toLowerCase()}</span>
                            <span>{task.ownerGithubLogin ? `@${task.ownerGithubLogin}` : 'Unassigned'}</span>
                          </div>
                          {task.status === 'BLOCKED' && task.blockedReason && <p className="mt-2 break-words text-zinc-300">{task.blockedReason}</p>}
                          {canManage && (
                            <select
                              aria-label={`Move ${task.title}`}
                              className="mt-2.5 h-7 w-full rounded-md border border-white/[0.1] bg-[#14161B] px-2 text-[11px] text-zinc-200"
                              value={task.status}
                              disabled={moving}
                              onChange={e => moveTask(task, e.target.value)}
                            >
                              {COLUMNS.map(opt => (
                                <option key={opt.key} value={opt.key}>{opt.label}</option>
                              ))}
                            </select>
                          )}
                          {blocking === task._id && <form className="mt-2 grid gap-2" onSubmit={event => {
                            event.preventDefault();
                            const reason = new FormData(event.currentTarget).get('reason').trim();
                            if (reason) moveTask(task, 'BLOCKED', reason);
                          }}>
                            <label>Blocked reason<textarea name="reason" className="input" maxLength={500} required/></label>
                            <div className="flex gap-2">
                              <Button size="sm" type="submit">Block task</Button>
                              <Button size="sm" type="button" variant="secondary" onClick={() => setBlocking(null)}>Cancel</Button>
                            </div>
                          </form>}
                        </m.article>
                      ))}
                      {colTasks.length === 0 && (
                        <p className="py-6 text-center text-[11px] text-zinc-600">No tasks</p>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}
