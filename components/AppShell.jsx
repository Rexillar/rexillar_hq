'use client';

import { createContext, useContext, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import {
  BarChart3, BookOpen, CircleCheck, Code2, FolderKanban, House, Menu, Network,
  PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Users, X,
} from 'lucide-react';
import Logo from './Logo';
import ContextInspector from './ContextInspector';
import { useWorkspaceAccess } from './WorkspaceAccess';
import { workspaceNavigation } from '@/lib/workspace-navigation';

const icons = { Home: House, 'My Work': CircleCheck, Projects: FolderKanban, Code: Code2,
  Documentation: BookOpen, Intelligence: BarChart3, Community: Users, Settings };
const preference = 'rexillar:sidebar-collapsed';

function ModuleList({ modules, compact, close }) {
  return <nav className="hq-modules" aria-label="Workspace">
    {modules.map(({ label, active, href }) => {
      const Icon = icons[label];
      return <Link key={label} href={href} prefetch={false} onClick={close}
        aria-label={label} aria-current={active ? 'location' : undefined}>
        <Icon size={17} strokeWidth={1.7} aria-hidden/>
        {compact ? <span className="hq-tip" aria-hidden>{label}</span> : <span>{label}</span>}
      </Link>;
    })}
  </nav>;
}

function Palette({ modules, open, setOpen }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [room, setRoom] = useState('');
  const [author, setAuthor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState(null);
  const rooms = modules.find(module => module.label === 'Community')?.tabs.filter(
    item => item.href === '/team' || item.href.startsWith('/hq/room/'),
  ) || [];
  const term = query.trim();
  useEffect(() => {
    if (!open) { setResult(null); return; }
    const term = query.trim();
    if (!term) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: term, channel: room, author, from, to });
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/rexillar/search?' + params, { signal: controller.signal, cache: 'no-store' });
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error();
        if (!controller.signal.aborted) setResult(json.data);
      } catch {
        if (!controller.signal.aborted) setResult(false);
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, query, room, author, from, to]);
  function change(setter) {
    return value => { setResult(null); setter(value); };
  }
  function close() { setResult(null); setOpen(false); }
  function go(href) { close(); router.push(href); }
  const groups = [
    ['Messages', result?.messages, row => row.body, row => row.author],
    ['Tasks', result?.tasks, row => row.title, row => row.status],
    ['Documents', result?.documents, row => row.title, row => row.category],
  ];
  return <Dialog.Root open={open} onOpenChange={next => next ? setOpen(true) : close()}>
    <Dialog.Portal>
      <Dialog.Overlay className="hq-nav-shade"/>
      <Dialog.Content className="hq-palette" aria-describedby={undefined}>
        <Dialog.Title className="sr-only">Command palette</Dialog.Title>
        <Command label="Search workspace" filter={(value, search, keywords) =>
          keywords?.includes('workspace-result') || value.toLowerCase().includes(search.toLowerCase().trim()) ? 1 : 0}>
          <div className="hq-query">
            <Search size={18} aria-hidden/>
            <Command.Input autoFocus value={query} onValueChange={change(setQuery)} maxLength={120} placeholder="Search workspace…"/>
            <Dialog.Close aria-label="Close search"><X size={18}/></Dialog.Close>
          </div>
          {term && <div className="grid grid-cols-2 gap-2 border-b border-white/10 p-3 sm:grid-cols-4">
            <select aria-label="Room" value={room} onChange={event => change(setRoom)(event.target.value)} className="min-w-0 rounded bg-zinc-800 p-1">
              <option value="">All rooms</option>
              {rooms.map(item => <option key={item.href} value={item.href === '/team' ? 'team-work' : item.href.split('/').at(-1)}>{item.label}</option>)}
            </select>
            <input aria-label="Author" placeholder="GitHub author" value={author} onChange={event => change(setAuthor)(event.target.value)} className="min-w-0 rounded bg-zinc-800 p-1"/>
            <input aria-label="From date" type="date" value={from} onChange={event => change(setFrom)(event.target.value)} className="min-w-0 rounded bg-zinc-800 p-1"/>
            <input aria-label="Through date" type="date" value={to} onChange={event => change(setTo)(event.target.value)} className="min-w-0 rounded bg-zinc-800 p-1"/>
          </div>}
          <Command.List>
            {term && result === null && <p role="status" className="p-3">Searching workspace…</p>}
            {term && result === false && <p role="status" className="p-3">Workspace search is unavailable.</p>}
            {result && groups.map(([heading, rows, title, detail]) => rows?.length > 0 &&
              <Command.Group key={heading} heading={heading}>
                {rows.map(row => <Command.Item key={row.id} value={heading + row.id} keywords={['workspace-result']} onSelect={() => go(row.href)}>
                  <span className="min-w-0 break-words">{title(row)} <small className="text-zinc-400">{detail(row)}</small></span>
                </Command.Item>)}
              </Command.Group>)}
            <Command.Empty>{result && 'No matching results.'}</Command.Empty>
            {modules.map(({ label, tabs }) => {
              const Icon = icons[label];
              return <Command.Group heading={label} key={label}>
                {tabs.map(item => <Command.Item key={item.href} value={label + ' ' + item.label}
                  onSelect={() => go(item.href)}><Icon size={16} aria-hidden/>{item.label}</Command.Item>)}
              </Command.Group>;
            })}
            <Command.Group heading="Quick actions">
              <Command.Item value="New private task" onSelect={() => go('/personal#new-task')}><Plus size={16}/>New private task</Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function Navigation({ publicView, repository, compact, toggle }) {
  const pathname = usePathname();
  const query = useSearchParams();
  const { admitted, canManage } = useWorkspaceAccess();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [context, setContext] = useState(false);
  const activeTab = useRef(null);
  const repo = repository || query.get('repo');
  const modules = workspaceNavigation({ pathname, view: query.get('view'), repo, admitted, canManage, publicView });
  const current = modules.find(item => item.active);
  const home = modules[0].href;
  useEffect(() => {
    setDrawer(false);
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pathname, query, admitted, canManage]);
  useEffect(() => {
    function openSearch() { setDrawer(false); setContext(false); setPalette(true); }
    function shortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.repeat) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        if (palette) setPalette(false); else openSearch();
      } else if (key === 'b' && !event.target.closest?.('input,textarea,select,[contenteditable="true"]')) {
        event.preventDefault();
        if (window.matchMedia('(max-width: 767px)').matches) setDrawer(value => !value);
        else toggle();
      }
    }
    const mobile = window.matchMedia('(max-width: 767px)');
    function resize() { if (!mobile.matches) setDrawer(false); }
    mobile.addEventListener('change', resize);
    window.addEventListener('keydown', shortcut);
    window.addEventListener('rexillar:open-cmdk', openSearch);
    return () => {
      mobile.removeEventListener('change', resize);
      window.removeEventListener('keydown', shortcut);
      window.removeEventListener('rexillar:open-cmdk', openSearch);
    };
  }, [palette, toggle]);

  return <>
    <aside className="hq-rail">
      <Link className="hq-brand" href={home} aria-label="REXILLAR HQ home">
        <Logo size={compact ? 'md' : 'sm'} showText={!compact} subtitle=""/>
      </Link>
      <ModuleList modules={modules} compact={compact}/>
    </aside>
    <header className="hq-bar">
      <Dialog.Root open={drawer} onOpenChange={setDrawer}>
        <Dialog.Trigger className="hq-menu" aria-label="Open navigation"><Menu size={20}/></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="hq-nav-shade"/>
          <Dialog.Content className="hq-drawer" aria-describedby={undefined}>
            <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
            <div><Link href={home} aria-label="REXILLAR HQ home" onClick={() => setDrawer(false)}><Logo size="sm" subtitle=""/></Link>
              <Dialog.Close aria-label="Close navigation"><X size={19}/></Dialog.Close></div>
            <ModuleList modules={modules} close={() => setDrawer(false)}/>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <button className="hq-toggle" onClick={toggle} aria-keyshortcuts="Control+B Meta+B"
        title={compact ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
        aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!compact}>
        {compact ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}
      </button>
      <strong>{current?.label || 'REXILLAR HQ'}</strong>
      <button className="hq-find" aria-label="Open command palette" aria-keyshortcuts="Control+K Meta+K" onClick={() => setPalette(true)}>
        <Search size={16}/><span>Search</span><kbd>Ctrl K</kbd>
      </button>
      {admitted && !publicView && <button aria-label="Open Context Graph" title="Context graph" onClick={() => setContext(true)}><Network size={17}/></button>}
    </header>
    {current?.tabs.length > 1 && <nav className="hq-module-tabs" aria-label={current.label + ' pages'}>
      {current.tabs.map(item => <Link key={item.href} href={item.href} prefetch={false}
        ref={item.active ? activeTab : null} aria-current={item.active ? 'page' : undefined}>{item.label}</Link>)}
    </nav>}
    <Palette modules={modules} open={palette} setOpen={setPalette}/>
    {admitted && !publicView && <ContextInspector key={repo} initialRepo={repo} open={context} onClose={() => setContext(false)}/>}
  </>;
}

export const HomeCache = createContext(null);
const FrameContext = createContext(null);

export default function AppShell({ children, wide = false, repository, ...props }) {
  const register = useContext(FrameContext);
  useEffect(() => {
    if (!register || !repository) return;
    register(repository);
    return () => register(null);
  }, [register, repository]);
  if (register) return wide ? children : <div className="mx-auto w-full max-w-[1400px]">{children}</div>;
  return <Frame {...props} wide={wide} repository={repository}>{children}</Frame>;
}

function Frame({ children, publicView = false, wide, repository, persistent }) {
  const cache = useRef(new Map());
  const [activeRepo, setActiveRepo] = useState(null);
  const [offline, setOffline] = useState(false);
  const pathname = usePathname();
  const content = useRef(null);
  useEffect(() => { content.current?.scrollTo(0,0); },[pathname]);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    return () => {
      window.removeEventListener('online',update);
      window.removeEventListener('offline',update);
    };
  }, []);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try { setCompact(localStorage.getItem(preference) === 'true'); } catch {}
  }, []);
  const toggle = useCallback(() => {
    setCompact(!compact);
    try { localStorage.setItem(preference, String(!compact)); } catch {}
  }, [compact]);
  return <LazyMotion features={domAnimation}><MotionConfig reducedMotion="user">
    <div className="hq-frame" data-theme="dark" data-compact={compact}>
      <Suspense fallback={<header className="hq-bar"/>}>
        <Navigation compact={compact} toggle={toggle} publicView={publicView} repository={activeRepo || repository}/>
      </Suspense>
      <div ref={content} className="hq-content rx-scroll" role="region" aria-label="Workspace content" tabIndex={0}>
        {offline && <div role="status" className="mb-3 text-sm text-amber-200">Offline · Reconnecting…</div>}
        <HomeCache.Provider value={cache.current}>
        <FrameContext.Provider value={persistent ? setActiveRepo : null}>
          <div className={wide ? 'w-full' : 'mx-auto w-full max-w-[1400px]'}>{children}</div>
        </FrameContext.Provider>
        </HomeCache.Provider>
      </div>
    </div>
  </MotionConfig></LazyMotion>;
}
