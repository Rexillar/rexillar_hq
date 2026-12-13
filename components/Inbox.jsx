'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Check, Mail, MailOpen } from 'lucide-react';
import { LoadingRows } from './WorkspaceLoading';

export default function Inbox({compact=false}) {
  const [items,setItems] = useState(null);
  const [filter,setFilter] = useState('All');
  const [error,setError] = useState('');
  const [refresh,setRefresh] = useState(0);
  const [pending,setPending] = useState(false);
  useEffect(() => {
    let current;
    const load = async () => {
      if (document.hidden) return;
      current?.abort();
      const c = new AbortController();
      current = c;
      try {
        const res = await fetch('/api/rexillar/inbox'+(compact?'?compact=1':''),{cache:'no-store',signal:c.signal});
        const json = await res.json();
        if (!res.ok || !json.success || !Array.isArray(json.data)) throw new Error();
        if (c.signal.aborted) return;
        setItems(json.data);
        setError(json.partial ? 'Assignments could not be verified.' : '');
      } catch {
        if (!c.signal.aborted) { setItems(null); setError('Inbox unavailable.'); }
      }
    };
    load();
    const tick = setInterval(load,30000);
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('rexillar:inbox') : null;
    channel?.addEventListener('message', load);
    window.addEventListener('focus',load);
    document.addEventListener('visibilitychange',load);
    return () => {clearInterval(tick); current?.abort(); channel?.close(); window.removeEventListener('focus',load); document.removeEventListener('visibilitychange',load);};
  },[compact,refresh]);

  async function mark(id,status) {
    if (pending) return;
    setPending(true);
    setItems(old=>old?.map(item=>item.id===id ? {...item,status}:item));
    try {
      const res=await fetch('/api/rexillar/inbox',{method:'PATCH',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({id,status})});
      if (!res.ok) throw new Error();
      if (typeof BroadcastChannel === 'function') {
        const channel = new BroadcastChannel('rexillar:inbox');
        channel.postMessage('refresh');
        channel.close();
      } else {
        setRefresh(n=>n+1);
      }
    } catch { toast.error('Could not update Inbox.'); setRefresh(n=>n+1); }
    finally { setPending(false); }
  }
  const visible=(items||[]).filter(item=>filter==='Done' ? item.status==='done' :
    item.status!=='done' && (filter==='All'||filter===item.kind));
  const unread=visible.filter(i=>i.status==='unread');
  if (compact && !unread.length) return null;
  const rows=compact ? unread.slice(0,3) : visible;
  return <section className={compact?'min-w-0':'rx-page space-y-5'}>
    {compact ? <div className="rx-between"><h2>Needs your attention</h2><Link className="rx-link" href="/hq/home?view=inbox">Inbox</Link></div> :
      <><h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <div className="flex flex-wrap gap-1">{['All','Mentions','Reviews','Replies','Assigned','Done'].map(name=>
          <button key={name} aria-pressed={filter===name} className="min-h-10 rounded-lg px-3 text-sm text-zinc-300 aria-pressed:bg-lime-300/10 aria-pressed:text-lime-200" onClick={()=>setFilter(name)}>{name}</button>)}</div>
        {items && <p className="rx-muted" aria-live="polite">{unread.length} unread</p>}</>}
    {error && <p role="status">{error} <button className="rx-link" onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>}
    {!items && !error && <LoadingRows label="Loading Inbox"/>}
    {items && !rows.length && !error && <p className="rx-muted">Nothing here yet. <Link className="rx-link" href="/hq/room/reviews">Read discussions</Link></p>}
    {rows.map(item=><div key={item.id} className="flex min-w-0 items-center gap-1">
      <Link className="rx-row min-w-0 flex-1" href={item.href} prefetch={false} onClick={()=>{if(item.status==='unread') mark(item.id,'read');}}>
        <span className="min-w-0"><strong className="block truncate">{item.title}</strong>
          <small>{item.status==='unread' && <b className="text-lime-300">New · </b>}{item.kind} · {item.detail}</small>
        </span>
      </Link>
      {!compact && <>
        <button className="p-3 text-zinc-300" disabled={pending} aria-label={item.status==='unread'?'Mark read':'Mark unread'} onClick={()=>mark(item.id,item.status==='unread'?'read':'unread')}>{item.status==='unread'?<MailOpen size={16}/>:<Mail size={16}/>}</button>
        {item.status!=='done' && <button className="p-3 text-zinc-300" disabled={pending} aria-label="Mark done" onClick={()=>mark(item.id,'done')}><Check size={16}/></button>}
      </>}
    </div>)}
  </section>;
}
