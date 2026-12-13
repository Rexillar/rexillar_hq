'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, m } from 'motion/react';
import { ArrowRight, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const statusLabel = value =>
  ({ PROPOSED: 'Proposed', PLANNED: 'Planned', ACTIVE: 'Active', ON_HOLD: 'On hold', COMPLETED: 'Completed', ARCHIVED: 'Archived' }[value] || value);
const healthLabel = value =>
  ({ ON_TRACK: 'On track', AT_RISK: 'At risk', BLOCKED: 'Blocked', UNKNOWN: 'Unknown' }[value] || value);
const healthTone = value =>
  ({ ON_TRACK: 'success', AT_RISK: 'warning', BLOCKED: 'danger' }[value] || 'neutral');

export default function ProjectPortfolio() {
  const [projects, setProjects] = useState([]);
  const [repositories, setRepositories] = useState([]);
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [filtered, setFiltered] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: '', identifier: '', description: '', repositoryNames: [] });

  const canManage = role === 'ADMIN' || role === 'MAINTAINER';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/hq/projects', { credentials: 'include' });
      const result = await response.json();
      if (!result.success) throw new Error(result.error || 'Could not load projects.');
      setUnavailable(Boolean(result.repositoryCheckUnavailable));
      setFiltered(Boolean(result.filtered));
      setProjects(result.data || []);
      setRepositories(result.repositories || []);
      setRole(result.member?.role || '');
      setError('');
    } catch (reason) {
      setProjects([]); setRepositories([]); setRole(''); setUnavailable(false);
      setError(reason.message || 'Could not load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function create(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch('/api/hq/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      setOpen(false);
      setForm({ name: '', identifier: '', description: '', repositoryNames: [] });
      toast.success('Project created');
      await load();
    } catch (reason) {
      toast.error(reason.message || 'Could not create project.');
      setError(reason.message || 'Could not create project.');
    } finally {
      setSubmitting(false);
    }
  }

  function toggleRepository(repository) {
    setForm(current => ({
      ...current,
      repositoryNames: current.repositoryNames.includes(repository)
        ? current.repositoryNames.filter(item => item !== repository)
        : [...current.repositoryNames, repository],
    }));
  }

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              REXILLAR HQ · ORGANIZATION
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Projects</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Software initiatives with explicit ownership, Kanban boards, and linked Rexillar repositories.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </Button>
            {canManage && (
              <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
                <Plus size={15} /> New project
              </Button>
            )}
          </div>
        </header>

        {unavailable && <p role="status" className="text-sm text-zinc-300">
          GitHub is unavailable. Repository-linked projects are hidden until access can be checked. Refresh to try again.
        </p>}
        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading && !projects.length && (
          <div className="space-y-2">
            <div className="hq-skeleton" style={{ height: 64 }} />
            <div className="hq-skeleton" style={{ height: 64 }} />
          </div>
        )}

        {!loading && !error && filtered && <p role="status">No projects match your repository access. <a href="/account" className="rx-link">Check account and access</a></p>}
        {!loading && !error && !unavailable && !filtered && !projects.length && (
          <Card className="max-w-xl p-6">
            <h2 className="text-base font-semibold text-zinc-100">No organization projects yet</h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Create a project when an initiative needs its own owner, lifecycle, and repository context.
            </p>
            {canManage ? (
              <Button variant="primary" size="sm" className="mt-4" onClick={() => setOpen(true)}>
                Create first project
              </Button>
            ) : (
              <p className="mt-3 text-xs text-zinc-500">Ask an administrator or maintainer to create the first project.</p>
            )}
          </Card>
        )}

        {!!projects.length && (
          <Card>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {projects.map(project => (
                <Link
                  key={project._id}
                  href={`/hq/projects/${project._id}`}
                  className="group grid grid-cols-1 items-center gap-3 px-5 py-4 transition-colors hover:bg-white/[0.03] md:grid-cols-12"
                >
                  <div className="min-w-0 md:col-span-5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#C8F65D]">{project.identifier}</span>
                      <span className="truncate text-sm font-semibold text-zinc-100">{project.name}</span>
                    </div>
                    {project.description && (
                      <p className="mt-0.5 truncate text-xs text-zinc-500">{project.description}</p>
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <Badge tone="neutral">{statusLabel(project.status)}</Badge>
                  </div>
                  <div className="md:col-span-2">
                    <Badge tone={healthTone(project.health)}>{healthLabel(project.health)}</Badge>
                  </div>
                  <div className="truncate font-mono text-xs text-zinc-400 md:col-span-2">
                    {project.repositoryNames?.length ? project.repositoryNames.join(', ') : 'Not linked'}
                  </div>
                  <div className="flex items-center justify-end gap-2 text-xs text-zinc-400 md:col-span-1">
                    <span>{project.ownerGithubLogin ? `@${project.ownerGithubLogin}` : '—'}</span>
                    <ArrowRight size={14} className="text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-200" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}

        <AnimatePresence>
          {open && (
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Portal forceMount>
                <Dialog.Overlay asChild>
                  <m.div
                    className="portfolio-dialog-wrap"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <Dialog.Content asChild>
                      <m.div
                        className="portfolio-dialog"
                        initial={{ opacity: 0, scale: 0.97, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: 6 }}
                      >
                        <div>
                          <p className="site-eyebrow">ORGANIZATION PROJECT</p>
                          <Dialog.Title asChild>
                            <h2>Create project</h2>
                          </Dialog.Title>
                          <Dialog.Description asChild>
                            <p>Projects are internal operating records. Linking a repository never changes its GitHub settings.</p>
                          </Dialog.Description>
                        </div>
                        <form onSubmit={create}>
                          <label>
                            Name
                            <input
                              className="input"
                              required
                              maxLength={120}
                              value={form.name}
                              onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
                              placeholder="REXILLAR HQ"
                            />
                          </label>
                          <label>
                            Identifier
                            <input
                              className="input"
                              required
                              maxLength={16}
                              value={form.identifier}
                              onChange={event => setForm(current => ({ ...current, identifier: event.target.value.toUpperCase() }))}
                              placeholder="RHQ"
                            />
                          </label>
                          <label>
                            Description
                            <textarea
                              className="input textarea"
                              maxLength={2000}
                              value={form.description}
                              onChange={event => setForm(current => ({ ...current, description: event.target.value }))}
                              placeholder="What outcome does this project own?"
                            />
                          </label>
                          <fieldset>
                            <legend>Available repositories</legend>
                            {repositories.length ? (
                              repositories.map(repository => (
                                <label className="portfolio-repository" key={repository}>
                                  <input
                                    type="checkbox"
                                    checked={form.repositoryNames.includes(repository)}
                                    onChange={() => toggleRepository(repository)}
                                  />
                                  {repository}
                                </label>
                              ))
                            ) : (
                              <p>No repositories discovered yet.</p>
                            )}
                          </fieldset>
                          <div className="portfolio-form-actions">
                            <Dialog.Close asChild>
                              <Button type="button" variant="secondary">Cancel</Button>
                            </Dialog.Close>
                            <Button type="submit" variant="primary" disabled={submitting}>
                              {submitting ? 'Creating…' : 'Create project'}
                            </Button>
                          </div>
                        </form>
                      </m.div>
                    </Dialog.Content>
                  </m.div>
                </Dialog.Overlay>
              </Dialog.Portal>
            </Dialog.Root>
          )}
        </AnimatePresence>
      </main>
    </AppShell>
  );
}
