'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m } from 'motion/react';
import { demoArchitectureNodes, demoGitCommits, demoImpactReport, demoProjects, demoRooms, demoTasks } from '@/lib/demo-fixtures';

const statusLabels = {
  BACKLOG: 'Backlog',
  TODO: 'Todo',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  BLOCKED: 'Blocked',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
  ACTIVE: 'Active',
  PLANNED: 'Planned',
};
const healthLabels = { ON_TRACK: 'On track', AT_RISK: 'At risk', UNKNOWN: 'Unknown' };

export default function DemoWorkspace() {
  const [selectedProjectId, setSelectedProjectId] = useState(demoProjects[0].id);
  const [filter, setFilter] = useState('ALL');
  const project = demoProjects.find(item => item.id === selectedProjectId);
  const tasks = useMemo(
    () => demoTasks.filter(task => task.projectId === selectedProjectId && (filter === 'ALL' || task.status === filter)),
    [selectedProjectId, filter],
  );

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <section className="demo-workspace" aria-label="Interactive REXILLAR HQ demo">
          <header>
            <div>
              <p className="site-eyebrow">SIMULATION WORKSPACE</p>
              <h2>Project execution</h2>
              <p>Try the filters below. These sample tasks stay in the demo.</p>
            </div>
            <span>SIMULATION MODE</span>
          </header>
          <div className="demo-workspace-layout">
            <aside>
              <p>PROJECTS</p>
              {demoProjects.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setSelectedProjectId(item.id); setFilter('ALL'); }}
                  className={selectedProjectId === item.id ? 'active' : ''}
                >
                  <strong>{item.identifier}</strong>
                  <span>{item.name}</span>
                  <small>{statusLabels[item.status]}</small>
                </button>
              ))}
              <p>ROOMS</p>
              {demoRooms.map(room => (
                <div key={room.room} className="demo-room">
                  <strong>{room.room}</strong>
                  <span>{room.text}</span>
                </div>
              ))}
            </aside>
            <main>
              <AnimatePresence mode="wait">
                <m.div
                  key={project.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
                  className="demo-project-head"
                >
                  <div>
                    <p className="site-eyebrow">{project.identifier} · PROJECT</p>
                    <h3>{project.name}</h3>
                    <p>{project.objective}</p>
                  </div>
                  <dl>
                    <div><dt>Status</dt><dd>{statusLabels[project.status]}</dd></div>
                    <div><dt>Health</dt><dd>{healthLabels[project.health]}</dd></div>
                    <div><dt>Repository</dt><dd>{project.repositoryNames.join(', ')}</dd></div>
                  </dl>
                </m.div>
              </AnimatePresence>
              <div className="demo-task-toolbar">
                <strong>Internal tasks</strong>
                <div>
                  {['ALL', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'].map(value => (
                    <button
                      type="button"
                      key={value}
                      className={filter === value ? 'active' : ''}
                      onClick={() => setFilter(value)}
                    >
                      {value === 'ALL' ? 'All' : statusLabels[value]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="demo-task-list">
                <AnimatePresence initial={false}>
                  {tasks.length ? (
                    tasks.map(task => (
                      <m.article
                        key={task.id}
                        layout
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14, ease: [0.2, 0, 0, 1] }}
                      >
                        <div>
                          <b>{task.title}</b>
                          <small>{task.github ? 'Linked Rexillar repository context' : 'Rexillar-only internal work'}</small>
                        </div>
                        <span className={`demo-status demo-status-${task.status.toLowerCase()}`}>
                          {statusLabels[task.status]}
                        </span>
                        <span>{task.priority.toLowerCase()}</span>
                        <span>{task.owner}</span>
                      </m.article>
                    ))
                  ) : (
                    <p style={{ padding: '16px 22px', color: 'var(--text-muted)', fontSize: '13px' }}>
                      No fixture tasks match this status.
                    </p>
                  )}
                </AnimatePresence>
              </div>
            </main>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#13151A] p-4 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">GIT STATION FIXTURE</p>
              <h3 className="mt-1 text-sm font-semibold text-zinc-100">Recent Commit DAG</h3>
              <div className="mt-3 space-y-2">
                {demoGitCommits.slice(0, 3).map(c => (
                  <div key={c.sha} className="rounded-lg border border-white/[0.06] bg-[#0B0C10] p-2">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#C8F65D]">
                      <span>{c.sha}</span>
                      <span className="text-zinc-500">{c.time}</span>
                    </div>
                    <div className="mt-1 truncate text-zinc-200">{c.message}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#13151A] p-4 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">ARCHITECTURE FIXTURE</p>
              <h3 className="mt-1 text-sm font-semibold text-zinc-100">7-Layer Tech Stack</h3>
              <div className="mt-3 space-y-2">
                {demoArchitectureNodes.slice(0, 3).map(n => (
                  <div key={n.id} className="rounded-lg border border-white/[0.06] bg-[#0B0C10] p-2">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="text-[#C8F65D]">{n.layer}</span>
                      <span className="text-zinc-500">{n.evidence}</span>
                    </div>
                    <div className="mt-1 truncate text-zinc-200">{n.name}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#13151A] p-4 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">CHANGE IMPACT FIXTURE</p>
              <h3 className="mt-1 text-sm font-semibold text-zinc-100">{demoImpactReport.readiness}</h3>
              <div className="mt-3 space-y-2">
                {demoImpactReport.components.map(comp => (
                  <div key={comp.name} className="rounded-lg border border-white/[0.06] bg-[#0B0C10] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-200">{comp.name}</span>
                      <span className="font-mono text-[10px] text-[#C8F65D]">{comp.provenance}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">{comp.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </MotionConfig>
    </LazyMotion>
  );
}
