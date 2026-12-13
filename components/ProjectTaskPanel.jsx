'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_KEYS = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE'];
const labels = {
  BACKLOG: 'Backlog',
  TODO: 'Todo',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  BLOCKED: 'Blocked',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};

export default function ProjectTaskPanel({ projectId }) {
  const [tasks, setTasks] = useState([]);
  const [login, setLogin] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', priority: 'MEDIUM', linkedGitHubUrl: '' });
  const [selectedTask, setSelectedTask] = useState(null);
  const [savingDetail, setSavingDetail] = useState(false);

  const linkedTask = useRef(null);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('task');
    const match = tasks.find(t => t._id === id);
    if (match && linkedTask.current !== id) {
      linkedTask.current = id;
      setSelectedTask(match);
    }
  }, [tasks]);

  const canManage = role === 'ADMIN' || role === 'MAINTAINER';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/hq/projects/${projectId}/tasks`, { credentials: 'include' });
      const result = await response.json();
      if (!result.success) throw new Error(result.error || 'Could not load project tasks.');
      setTasks(result.data || []);
      setLogin(result.member?.githubLogin || '');
      setRole(result.member?.role || '');
      setError('');
    } catch (reason) {
      setError(reason.message || 'Could not load project tasks.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    function onEsc(e) {
      if (e.key === 'Escape') {
        if (selectedTask) setSelectedTask(null);
        else if (open) setOpen(false);
      }
    }
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [selectedTask, open]);

  const filteredTasks = useMemo(
    () => (filter === 'ALL' ? tasks : tasks.filter(task => task.status === filter)),
    [tasks, filter],
  );

  async function create(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const response = await fetch(`/api/hq/projects/${projectId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      setForm({ title: '', description: '', priority: 'MEDIUM', linkedGitHubUrl: '' });
      setOpen(false);
      toast.success('Project task created');
      await load();
    } catch (reason) {
      toast.error(reason.message || 'Could not create task.');
      setError(reason.message || 'Could not create task.');
    } finally {
      setSubmitting(false);
    }
  }

  async function updateTask(taskId, patch, { closeDrawer = false } = {}) {
    const previousTasks = tasks;
    const previousSelected = selectedTask;

    setTasks(current => current.map(t => (t._id === taskId ? { ...t, ...patch } : t)));
    if (selectedTask?._id === taskId) {
      setSelectedTask(current => (current ? { ...current, ...patch } : null));
    }
    setSavingDetail(true);

    try {
      const response = await fetch(`/api/hq/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error || 'Update failed.');
      setTasks(current => current.map(t => (t._id === taskId ? result.data : t)));
      if (closeDrawer) setSelectedTask(null);
      else if (selectedTask?._id === taskId) setSelectedTask(result.data);
      toast.success('Task updated');
    } catch (reason) {
      setTasks(previousTasks);
      setSelectedTask(previousSelected);
      toast.error(reason.message || 'Could not update task. Changes rolled back.');
    } finally {
      setSavingDetail(false);
    }
  }

  return (
    <section className="project-tasks">
      <header>
        <div>
          <p className="site-eyebrow">INTERNAL EXECUTION</p>
          <h2>Project tasks</h2>
        </div>
        {canManage && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>
            <Plus size={14} /> Add task
          </button>
        )}
      </header>

      {tasks.length > 0 && (
        <div className="hq-filter-pills" role="tablist" aria-label="Filter tasks by status">
          {['ALL', ...STATUS_KEYS].map(key => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                className={`hq-filter-pill${active ? ' active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {active && (
                  <m.span
                    layoutId="task-filter-pill"
                    className="hq-filter-pill-bg"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  />
                )}
                <span>{key === 'ALL' ? `All (${tasks.length})` : labels[key]}</span>
              </button>
            );
          })}
        </div>
      )}

      {error && <div role="alert" className="hq-error">{error}</div>}

      {loading ? (
        <div className="hq-skeleton-stack" aria-label="Loading project tasks">
          <div className="hq-skeleton" />
          <div className="hq-skeleton" />
          <div className="hq-skeleton" />
        </div>
      ) : filteredTasks.length ? (
        <div className="project-task-table">
          <div className="project-task-head">
            <span>Task</span><span>Status</span><span>Priority</span><span>Owner</span>
          </div>
          <AnimatePresence initial={false}>
            {filteredTasks.map(task => (
              <m.article
                key={task._id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
                className="project-task-row"
                onClick={() => setSelectedTask(task)}
              >
                <div>
                  <b>{task.title}</b>
                  {task.linkedGitHubUrl && (
                    <a
                      href={task.linkedGitHubUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={e => e.stopPropagation()}
                    >
                      Linked GitHub work ↗
                    </a>
                  )}
                </div>
                <span>
                  <span className="hq-status-badge" data-status={task.status}>
                    {labels[task.status] || task.status}
                  </span>
                </span>
                <span>{task.priority.toLowerCase()}</span>
                <span>{task.ownerGithubLogin ? `@${task.ownerGithubLogin}` : 'Unassigned'}</span>
              </m.article>
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <p className="text-muted">
          {tasks.length ? 'No tasks match this status filter.' : 'No internal tasks yet. GitHub issues stay separate until deliberately linked.'}
        </p>
      )}

      <AnimatePresence>
        {open && (
          <m.div
            className="portfolio-dialog-wrap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setOpen(false)}
          >
            <m.div
              className="portfolio-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="new-task-title"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={e => e.stopPropagation()}
            >
              <div>
                <p className="site-eyebrow">INTERNAL TASK</p>
                <h2 id="new-task-title">Add project task</h2>
                <p>This creates Rexillar-only work. It does not create or modify a GitHub issue.</p>
              </div>
              <form onSubmit={create}>
                <label>Assign to GitHub username<input className="input" value={form.assignee || ''} placeholder="Yourself" onChange={e => setForm(current => ({ ...current, assignee: e.target.value }))} /></label>
                {login && <Button type="button" size="sm" variant="secondary" onClick={() => setForm(current => ({...current, assignee:login}))}>Assign to me (@{login})</Button>}
                <label>
                  Task title
                  <input
                    className="input"
                    required
                    maxLength={240}
                    value={form.title}
                    onChange={event => setForm(current => ({ ...current, title: event.target.value }))}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    className="input textarea"
                    maxLength={8000}
                    value={form.description}
                    onChange={event => setForm(current => ({ ...current, description: event.target.value }))}
                  />
                </label>
                <label>
                  Priority
                  <select
                    className="input"
                    value={form.priority}
                    onChange={event => setForm(current => ({ ...current, priority: event.target.value }))}
                  >
                    <option value="URGENT">Urgent</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </label>
                <label>
                  Optional Rexillar GitHub URL
                  <input
                    className="input"
                    type="url"
                    value={form.linkedGitHubUrl}
                    onChange={event => setForm(current => ({ ...current, linkedGitHubUrl: event.target.value }))}
                    placeholder="https://github.com/Rexillar/..."
                  />
                </label>
                <div className="portfolio-form-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitting ? 'Creating…' : 'Create task'}
                  </button>
                </div>
              </form>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedTask && (
          <m.div
            className="hq-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setSelectedTask(null)}
          >
            <m.aside
              className="hq-drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="task-drawer-title"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 36 }}
              onClick={e => e.stopPropagation()}
            >
              <header className="hq-drawer-header">
                <div>
                  <p className="site-eyebrow">TASK DETAIL</p>
                  <h2 id="task-drawer-title" style={{ fontSize: '16px', marginTop: '2px' }}>
                    {selectedTask.title}
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label="Close task detail"
                  onClick={() => setSelectedTask(null)}
                >
                  <X size={18} />
                </button>
              </header>

              <div className="hq-drawer-body">
                <label>
                  Title
                  <input
                    className="input"
                    disabled={!canManage}
                    value={selectedTask.title}
                    onChange={e => setSelectedTask(curr => ({ ...curr, title: e.target.value }))}
                  />
                </label>
                {canManage && (
                  <label>
                    HQ owner (GitHub login)
                    <input
                      className="input"
                      placeholder="Leave blank to unassign"
                      disabled={savingDetail}
                      value={selectedTask.ownerGithubLogin || ''}
                      onChange={e => setSelectedTask(curr => ({ ...curr, ownerGithubLogin: e.target.value }))}
                    />
                  </label>
                )}
                {canManage && login && selectedTask.ownerGithubLogin !== login && (
                  <Button type="button" size="sm" variant="secondary" disabled={savingDetail}
                    onClick={() => setSelectedTask(current => ({...current, ownerGithubLogin:login}))}>
                    Assign to me (@{login})
                  </Button>
                )}
                <label>
                  Status
                  <select
                    className="input"
                    disabled={!canManage}
                    value={selectedTask.status}
                    onChange={e => setSelectedTask(curr => ({ ...curr, status: e.target.value }))}
                  >
                    {Object.entries(labels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                {selectedTask.status === 'BLOCKED' && <label>
                  Blocked reason
                  <textarea className="input textarea" disabled={!canManage} rows={2} maxLength={500}
                    value={selectedTask.blockedReason || ''}
                    onChange={e => setSelectedTask(curr => ({ ...curr, blockedReason: e.target.value }))}/>
                </label>}
                <label>
                  Priority
                  <select
                    className="input"
                    disabled={!canManage}
                    value={selectedTask.priority}
                    onChange={e => setSelectedTask(curr => ({ ...curr, priority: e.target.value }))}
                  >
                    <option value="URGENT">Urgent</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </label>
                <label>
                  Description
                  <textarea
                    className="input textarea"
                    disabled={!canManage}
                    rows={5}
                    value={selectedTask.description || ''}
                    onChange={e => setSelectedTask(curr => ({ ...curr, description: e.target.value }))}
                  />
                </label>
                {selectedTask.linkedGitHubUrl && (
                  <a
                    href={selectedTask.linkedGitHubUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--accent)', fontSize: '13px', fontWeight: 600 }}
                  >
                    Open linked GitHub work ↗
                  </a>
                )}
              </div>

              {canManage && (
                <footer className="hq-drawer-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setSelectedTask(null)}>
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={savingDetail || (selectedTask.status === 'BLOCKED' && !selectedTask.blockedReason?.trim())}
                    onClick={() =>
                      updateTask(
                        selectedTask._id,
                        {
                          title: selectedTask.title,
                          description: selectedTask.description || '',
                          status: selectedTask.status,
                          ...(selectedTask.status === 'BLOCKED' ? { blockedReason: selectedTask.blockedReason } : {}),
                          priority: selectedTask.priority,
                          updatedAt: selectedTask.updatedAt,
                          ...(selectedTask.ownerGithubLogin !== tasks.find(t => t._id === selectedTask._id)?.ownerGithubLogin
                            ? { ownerGithubLogin: selectedTask.ownerGithubLogin }
                            : {}),
                        },
                        { closeDrawer: true },
                      )
                    }
                  >
                    {savingDetail ? 'Saving…' : 'Save changes'}
                  </button>
                </footer>
              )}
            </m.aside>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}
