'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInPath } from '@/lib/workspace-destination';
import { LoadingRows } from '@/components/WorkspaceLoading';
import { Suspense, useContext, useEffect, useState } from 'react';
import { ArrowUpRight, ChevronRight, GitPullRequest, MessageCircle, Plus, X } from 'lucide-react';
import AppShell, { HomeCache } from '@/components/AppShell';
import Inbox from '@/components/Inbox';
import Identity from '@/components/Identity';
import { workspaceRoomLabels } from '@/lib/workspace-rooms';

const chat = '/hq/room/reviews';


function useResource(path) {
  const router = useRouter();
  const cache = useContext(HomeCache);
  const [result, setResult] = useState(() => {
    const previous = cache?.get(path);
    return previous && previous.expires > Date.now() ? previous.value : {};
  });
  const [version, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const reconnect = () => retry(n => n + 1);
    window.addEventListener('online', reconnect);
    const privateWork = path === '/api/rexillar/my-work';
    const recheck = () => { if (!document.hidden) reconnect(); };
    const interval = privateWork ? setInterval(recheck, 30000) : null;
    if (privateWork) document.addEventListener('visibilitychange', recheck);
    fetch(path, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (controller.signal.aborted) return;
      if (response.status === 401) { cache?.clear(); router.replace(signInPath(location.pathname + location.search)); return; }
      if (response.status === 403) { cache?.delete(path); return setResult({ restricted: true }); }
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error();
      if (controller.signal.aborted) return;
      // Scope cached data to this layout. Always fetch fresh chat to avoid replaying deleted content.
      if (!path.includes('/messages') && !path.endsWith('/room-reads')) cache?.set(path, {value:json, expires:Date.now()+15000});
      setResult(json);
    }).catch(() => { if (!controller.signal.aborted) setResult({ failed: true }); });
    return () => {
      controller.abort();
      window.removeEventListener('online', reconnect);
      if (privateWork) {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', recheck);
      }
    };
  }, [path, version, router, cache]);
  return { ...result, retry: () => retry(n => n + 1) };
}

function State({ source, children }) {
  if (source.restricted) return <p className="rx-muted">Access is restricted. Contact a Rexillar maintainer to check your membership.</p>;
  if (source.failed) return <p className="rx-muted">Couldn’t load this section. <button className="rx-link" onClick={source.retry}>Try again</button></p>;
  return source.data ? children : <LoadingRows label="Loading"/>;
}

export default function Home() {
  return <Suspense fallback={<LoadingRows label="Opening Home"/>}><HomeView/></Suspense>;
}

function HomeView() {
  return useSearchParams().get('view') === 'inbox' ? <AppShell><Inbox/></AppShell> : <Today/>;
}

function Today() {
  const profile = useResource('/api/auth/me');
  const work = useResource('/api/rexillar/my-work');
  const feed = useResource('/api/rexillar/messages?channel=reviews&recent=1');
  const rooms = useResource('/api/rexillar/room-reads');
  const account = profile.data?.user?.githubLogin || profile.data?.user?._id;
  const guideKey = 'rexillar:home-guide:v2:' + account;
  const [guide, setGuide] = useState(false);
  const [today, setToday] = useState('');
  const [greeting, setGreeting] = useState('Welcome');
  useEffect(() => {
    setToday(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }));
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
    if (!account) return;
    try { setGuide(!localStorage.getItem(guideKey)); } catch { setGuide(true); }
  }, [account, guideKey]);
  function dismiss() {
    setGuide(false);
    try { localStorage.setItem(guideKey, 'done'); localStorage.setItem('rexillar:review-guide:v2:' + account, 'done'); } catch {}
  }
  const user = profile.data?.user;
  const first = user?.displayName?.trim().split(/\s+/)[0] || user?.githubLogin;
  const reviews = work.data?.reviews || [];
  const issues = work.data?.issues || [];
  const recent = (feed.data || []).filter(row=>!row.deletedAt).slice(-5).reverse();
  return <AppShell><main className="rx-page rx-home">
    <header className="rx-welcome">
      <div>
        <p>{today}</p>
        <h1>{greeting}{first && ', ' + first}</h1>
      </div>
      {feed.writable ? <Link className="rx-primary" href={chat + '?compose=1'} onClick={dismiss}><Plus size={19}/>Request a review</Link> :
        feed.data ? <Link className="rx-primary" href={chat}>Read discussions <ChevronRight size={17}/></Link> : null}
    </header>
    {guide && <aside className="rx-hint">
      <button onClick={dismiss} aria-label="Dismiss welcome"><X size={17}/></button>
      <strong>Get started in HQ</strong>
      {work.data && <p><Link className="rx-link" href={'/hq/room/welcome' + (feed.writable ? '?compose=1' : '')}>
        {feed.writable ? 'Say hello in Welcome' : 'Read the Welcome room'}
      </Link>.</p>}
      {feed.writable && <p>Attach a commit or pull request when you ask for feedback.
        {work.data && ' Type @ followed by a teammate’s GitHub handle to mention them.'}</p>}
      {work.restricted && <p><Link className="rx-link" href="/account">Check team access</Link> and ask a Rexillar maintainer to review your invitation if you are joining the team.</p>}
    </aside>}
    <nav aria-label="Daily workspace" className="mb-4 flex flex-wrap gap-4">
      <Link className="rx-link" href="/hq/home?view=inbox">Inbox</Link>
      <Link className="rx-link" href={work.data ? '/team' : chat}>Chat</Link>
      <Link className="rx-link" href="/hq/projects">Projects</Link>
    </nav>
    <Inbox compact/>
    <div className="rx-columns">
      <section><div className="rx-between"><h2>Waiting for your review</h2>{reviews.length > 0 && <span className="rx-count">{reviews.length}</span>}</div>
        {work.restricted ? <p className="rx-muted">Team review assignments require approval. <Link className="rx-link" href="/account">Check team access</Link>.</p> :
        <State source={work}>{work.data?.status && work.data.status !== "cached" ? <p className="rx-muted">{work.data.status} <Link className="rx-link" href="/account">Check account</Link></p> : null}
          {reviews.length ? reviews.map(row =>
          <a className="rx-row" key={row._id} href={row.url} target="_blank" rel="noreferrer">
            <GitPullRequest size={20}/><span><strong>{row.title}</strong><small>{row.repository} #{row.number}</small></span><ArrowUpRight size={17}/>
          </a>) : work.data?.status && work.data.status !== "cached" ? null : <p className="rx-muted">No pending GitHub reviews in the last sync. <Link className="rx-link" href="/rexillar?view=issues">Explore issues and PRs</Link></p>}</State>}
      </section>
      {work.data && <section>
        <div className="rx-between"><h2>Assigned issues</h2></div>
        {issues.length ? issues.slice(0, 5).map(row =>
          <a className="rx-row" key={row._id} href={row.url} target="_blank" rel="noreferrer">
            <span><strong>{row.title}</strong><small>{row.repository} #{row.number}</small></span><ArrowUpRight size={17}/>
          </a>) : <p className="rx-muted">No assigned issues in the last sync. <Link className="rx-link" href="/rexillar?view=mywork">Open My Work</Link></p>}
      </section>}
      <section>
        <div className="rx-between"><h2>Unread rooms</h2></div>
        <State source={rooms}>{rooms.data?.length ? rooms.data.map(row =>
          <Link key={row.room} className="rx-row" href={row.href}>
            <MessageCircle size={18}/><span><strong>{workspaceRoomLabels[row.room]}</strong></span><ChevronRight size={17}/>
          </Link>) : <p className="rx-muted">No unread rooms. <Link className="rx-link" href={work.data ? '/team' : chat}>Open chat</Link></p>}</State>
      </section>
      <section><div className="rx-between"><h2>Recent discussions</h2><Link className="rx-link" href={chat}>View all</Link></div>
        <State source={feed}>{recent.length ? recent.map(row =>
          <Link key={row._id} className="rx-row" href={chat + '?thread=' + row._id}>
            <Identity name={row.authorName}/>
            <span><strong>{row.insight?.title || row.body}</strong><small>{row.authorName} · {row.replies || 0} {row.replies === 1 ? 'reply' : 'replies'}</small></span>
            <MessageCircle size={17}/>
          </Link>) : <p className="rx-muted">Be the first to ask for feedback. {feed.writable && 'Share a commit to start the first one.'}</p>}</State>
      </section>
    </div>
  </main></AppShell>;
}
