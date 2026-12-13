'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signInPath } from '@/lib/workspace-destination';
import { LoadingRows } from '@/components/WorkspaceLoading';
import { useContext, useEffect, useState } from 'react';
import { ArrowUpRight, ChevronRight, GitPullRequest, MessageCircle, Plus, X } from 'lucide-react';
import AppShell, { HomeCache } from '@/components/AppShell';
import Identity from '@/components/Identity';

const chat = '/hq/room/reviews';
const guideKey = 'rexillar:home-guide:v1';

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
    fetch(path, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (controller.signal.aborted) return;
      if (response.status === 401) { cache?.clear(); router.replace(signInPath(location.pathname + location.search)); return; }
      if (response.status === 403) { cache?.delete(path); return setResult({ restricted: true }); }
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error();
      if (controller.signal.aborted) return;
      // Scope cached data to this layout. Always fetch fresh chat to avoid replaying deleted content.
      if (!path.includes('/messages')) cache?.set(path, {value:json, expires:Date.now()+15000});
      setResult(json);
    }).catch(() => { if (!controller.signal.aborted) setResult({ failed: true }); });
    return () => { controller.abort(); window.removeEventListener('online', reconnect); };
  }, [path, version, router, cache]);
  return { ...result, retry: () => retry(n => n + 1) };
}

function State({ source, children }) {
  if (source.restricted) return <p className="rx-muted">Access is restricted. Contact a Rexillar maintainer to check your membership.</p>;
  if (source.failed) return <p className="rx-muted">Couldn’t load this section. <button className="rx-link" onClick={source.retry}>Try again</button></p>;
  return source.data ? children : <LoadingRows label="Loading"/>;
}

export default function Home() {
  const profile = useResource('/api/auth/me');
  const work = useResource('/api/rexillar/my-work');
  const feed = useResource('/api/rexillar/messages?channel=reviews');
  const [guide, setGuide] = useState(false);
  const [today, setToday] = useState('');
  const [greeting, setGreeting] = useState('Welcome');
  useEffect(() => {
    setToday(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }));
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
    try { setGuide(!localStorage.getItem(guideKey)); } catch { setGuide(true); }
  }, []);
  function dismiss() {
    setGuide(false);
    try { localStorage.setItem(guideKey, 'done'); localStorage.setItem('rexillar:review-guide:v1', 'done'); } catch {}
  }
  const user = profile.data?.user;
  const first = user?.displayName?.trim().split(/\s+/)[0] || user?.githubLogin;
  const reviews = work.data?.reviews || [];
  const recent = feed.data?.slice(-5).reverse() || [];
  return <AppShell><main className="rx-page rx-home">
    <header className="rx-welcome">
      <div>
        <p>{today}</p>
        <h1>{greeting}{first && ', ' + first}</h1>
      </div>
      {feed.writable ? <Link className="rx-primary" href={chat + '?compose=1'} onClick={dismiss}><Plus size={19}/>Request a review</Link> :
        feed.data ? <Link className="rx-primary" href={chat}>Read discussions <ChevronRight size={17}/></Link> : null}
    </header>
    {guide && feed.writable && <aside className="rx-hint">
      <button onClick={dismiss} aria-label="Dismiss welcome"><X size={17}/></button>
      <strong>Start with one question</strong>
      <p>Paste a public commit link and ask what to check. Feedback stays in one thread.</p>
    </aside>}
    <div className="rx-columns">
      <section><div className="rx-between"><h2>Waiting for your review</h2>{reviews.length > 0 && <span className="rx-count">{reviews.length}</span>}</div>
        {work.restricted ? <p className="rx-muted">Assigned reviews need team access. Ask a maintainer to invite you, or <Link className="rx-link" href={chat}>browse public discussions</Link>.</p> :
        <State source={work}>{reviews.length ? reviews.map(row =>
          <a className="rx-row" key={row._id} href={row.url} target="_blank" rel="noreferrer">
            <GitPullRequest size={20}/><span><strong>{row.title}</strong><small>{row.repository} #{row.number}</small></span><ArrowUpRight size={17}/>
          </a>) : <p className="rx-muted">You’re caught up. <Link className="rx-link" href="/rexillar?view=issues">Explore issues and PRs</Link></p>}</State>}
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
