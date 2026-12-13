'use client';

import { useRoomUpdates, useRoomDraft } from '@/lib/use-room-updates';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowUpRight, ChevronRight, LoaderCircle, Paperclip, GitCommitHorizontal, Hash, MessageSquare, RefreshCw, Send, X } from 'lucide-react';
import MessageActions from './MessageActions';
import Identity from '@/components/Identity';
import AppShell from '@/components/AppShell';
import { mentionPattern } from '@/lib/mentions';
import { reviewLink } from '@/lib/review-link';

const endpoint = '/api/rexillar/messages';
const accent = 'text-[#C8F65D]';
const quickReactions = { '👍': 'Thumbs up', '🎉': 'Celebrate', '👀': 'Eyes' };

function Reactions({ row, actions }) {
  const [pending, setPending] = useState(false);
  const [updated, setUpdated] = useState(null);
  const reactions = updated?.source === row ? updated.reactions : row.reactions || [];
  const options = new Set([...reactions.map(item => item.emoji), ...(actions.writable ? Object.keys(quickReactions) : [])]);
  if (row.deletedAt || !options.size) return null;

  async function toggle(emoji) {
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row._id, channel: actions.room, parentId: row.parentId || null, reaction: emoji }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error);
      setUpdated({ source: row, reactions: result.reactions });
    } catch (error) {
      toast.error(error.message || 'Could not update reaction.');
    } finally {
      setPending(false);
      actions.refresh();
    }
  }

  return <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Message reactions">
    {[...options].map(emoji => {
      const reaction = reactions.find(item => item.emoji === emoji);
      const label = quickReactions[emoji] || emoji;
      const content = <>{emoji}{reaction?.count ? ' ' + reaction.count : ''}</>;
      const style = 'rounded border border-white/15 px-2 py-1 text-xs aria-pressed:border-lime-300 aria-pressed:text-lime-300';
      return actions.writable ? <button key={emoji} type="button" className={style} disabled={pending}
        aria-label={label + ' reaction' + (reaction?.count ? ', ' + reaction.count : '')}
        aria-pressed={Boolean(reaction?.reacted)} onClick={() => toggle(emoji)}>{content}</button>
        : <span key={emoji} className={style} aria-label={label + ', ' + reaction.count}>{content}</span>;
    })}
  </div>;
}

function FollowThread({ row, room, refresh }) {
  const [pending, setPending] = useState(false);
  const [following, setFollowing] = useState(null);
  const active = following?.source === row ? following.value : Boolean(row.following);

  async function toggle() {
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row._id, channel: room, following: !active }),
      });
      if (!response.ok) throw new Error();
      setFollowing({ source: row, value: !active });
      refresh();
    } catch {
      toast.error('Could not update thread following.');
    } finally {
      setPending(false);
    }
  }

  return <button type="button" className="rx-link min-h-9" aria-pressed={active} disabled={pending} onClick={toggle}>
    Follow thread
  </button>;
}

function Message({ row, open, grouped, actions }) {
  const link = reviewLink(row.githubUrl);
  const insight = row.insight;
  const date = new Date(row.createdAt);
  const changeCount = (insight?.additions || 0) + (insight?.deletions || 0);
  return (
    <article id={(actions.closeThread ? 'thread-' : 'message-') + row._id} className={'rx-message' + (grouped ? ' grouped' : '')}>
      {!grouped && <Identity name={row.authorName}/>}
      <div>
        <MessageActions row={row} {...actions}/>
        {!grouped && <header>
          <strong>{row.authorName}</strong>
          {row.authorGithubLogin && <span>@{row.authorGithubLogin}</span>}
          <time dateTime={row.createdAt} title={date.toLocaleString()}>{date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
        </header>}
        {(row.mentioned || row.mentionedInThread) && <span className="text-xs font-semibold text-lime-300">
          {row.mentioned ? 'Mentioned you' : 'Mentioned you in a reply'}
        </span>}
        {row.deletedAt ? <p className="italic text-zinc-400">Message deleted</p> : <p>{row.body.split(mentionPattern).map((piece,i) => i % 2 === 0 ? piece :
          row.mentionTags?.includes(piece.toLowerCase())
            ? <mark key={i} className="rounded bg-lime-300/10 px-1 text-lime-200">@{piece}</mark>
            : '@' + piece)}{row.editedAt && <small className="ml-2 text-zinc-400">edited</small>}</p>}
        {link && <a className="rx-change" href={link.url} target="_blank" rel="noreferrer">
          <span><GitCommitHorizontal size={18}/>{link.repo} · {link.kind === 'commit' ? link.id.slice(0, 8) : link.kind + ' #' + link.id}<ArrowUpRight size={16}/></span>
          {insight?.title && <>
            <strong>{insight.title}</strong>
            {changeCount > 0 && <div className="rx-diff">
              <b>+{insight.additions}</b><b>−{insight.deletions}</b>
              <span><i style={{ width: (100 * insight.additions / changeCount) + '%' }}/></span>
            </div>}
            {insight.paths?.map(path => <code key={path}>{path}</code>)}
          </>}
        </a>}
        {row.reviewState && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
          <span className="rounded bg-white/5 px-2 py-1">{row.reviewState === 'OPEN' ? 'Review requested' : 'Resolved'} · {row.reviewerLogin ? '@'+row.reviewerLogin : 'Open to the room'}</span>
          {row.canResolve && <button type="button" className="rx-link min-h-9" onClick={async () => {
            const reviewState=row.reviewState==='OPEN'?'RESOLVED':'OPEN';
            try {
              const res=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row._id,channel:actions.room,reviewState})});
              if (!res.ok) throw new Error();
              toast.success(reviewState==='OPEN'?'Review reopened':'Review resolved');
            } catch { toast.error('Could not change review. Check your access and retry.'); }
            actions.refresh();
          }}>{row.reviewState==='OPEN'?'Resolve review':'Reopen review'}</button>}
        </div>}
        <Reactions row={row} actions={actions}/>
        {actions.closeThread && !row.deletedAt && <FollowThread row={row} room={actions.room} refresh={actions.refresh}/>}
        {open && <button onClick={() => open(row)} className="rx-replies">
          <MessageSquare size={15}/>{row.replies ? row.replies + (row.replies === 1 ? ' reply' : ' replies') : 'Discuss'}<ChevronRight size={14}/>
        </button>}
      </div>
    </article>
  );
}

function Messages({ rows, open, actions }) {
  const today = new Date().toDateString();
  return rows.map((row, index) => {
    const date = new Date(row.createdAt);
    const previous = rows[index - 1];
    const dayBreak = !previous || date.toDateString() !== new Date(previous.createdAt).toDateString();
    const grouped = !open && !dayBreak && row.authorGithubLogin && row.authorGithubLogin === previous.authorGithubLogin &&
      date - new Date(previous.createdAt) < 300000;
    return <div key={row._id}>
      {dayBreak && <div className="rx-day">{date.toDateString() === today ? 'Today' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</div>}
      <Message row={row} open={open} grouped={grouped} actions={actions}/>
    </div>;
  });
}

function Feed({ room, parent, open, close, revision, refresh, drafts, setStream }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const key = parent?._id || 'room';
  const [body, setBody] = useState(() => drafts.current.get(key)?.body || '');
  const [tag, setTag] = useState(() => drafts.current.get(key)?.tag || '');
  const [attach, setAttach] = useState(false);
  const linked = reviewLink(tag);
  const [reviewer, setReviewer] = useState(() => drafts.current.get(key)?.reviewer || '');
  const [review, setReview] = useState(() => !!drafts.current.get(key)?.review);
  const [older, setOlder] = useState(0);
  const [moreBelow,setMoreBelow] = useState(false);
  const [retrySend, setRetrySend] = useState(false);
  const delivery = useRef(drafts.current.get(key)?.delivery || null);
  const draft = {body, tag, reviewer, review, delivery:delivery.current};
  useRoomDraft(data?.account,room,key,draft,saved=>{
    setBody(saved.body); setTag(saved.tag); setReviewer(saved.reviewer || ''); setReview(!!saved.review);
    setAttach(!!saved.tag || !!saved.review); delivery.current=saved.delivery;
  });
  useEffect(() => {
    if (body || tag) drafts.current.set(key, { body, tag, review, reviewer, delivery:delivery.current });
    else drafts.current.delete(key);
  }, [key, drafts, body, tag, review, reviewer, retrySend]);
  const [sending, setSending] = useState(false);
  const list = useRef(null);
  const editor = useRef(null);
  const [directory, setDirectory] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [active, setActive] = useState(0);
  const token = data?.canMention && cursor !== null && body.slice(0,cursor).match(/(?:^|\s)@([\w-]*)$/);
  const query = token ? token[1].toLowerCase() : '';
  const choices = token && directory ? [
    ...(directory.mentors ? ['mentor'] : []), ...directory.logins,
  ].filter(name => name.startsWith(query)).slice(0,4) : [];
  const lookup = Boolean((token || (review && data?.canMention)) && !directory);
  useEffect(() => {
    if (!lookup) return;
    const controller = new AbortController();
    fetch(endpoint + '?channel=' + room + '&mentions=1', {signal:controller.signal,cache:'no-store'})
      .then(res => res.json()).then(result => {
        if (result.success && !controller.signal.aborted) setDirectory(result);
      }).catch(() => {});
    return () => controller.abort();
  }, [lookup,room]);

  function insertMention(name) {
    const start = cursor - query.length - 1;
    const after = body.slice(cursor).replace(/^[\w-]* */, '');
    const prefix = body.slice(0,start) + '@' + name + ' ';
    if (prefix.length + after.length > 4000) return;
    setBody(prefix + after);
    setCursor(null);
    requestAnimationFrame(() => {
      editor.current?.focus();
      editor.current?.setSelectionRange(prefix.length,prefix.length);
    });
  }
  useEffect(() => {
    const field = editor.current;
    if (field) {
      field.style.height = 'auto';
      field.style.height = Math.min(field.scrollHeight, 112) + 'px';
    }
  }, [body, data?.writable]);
  const initialized = useRef(false);
  useEffect(() => {
    if (!data || parent || initialized.current || room !== 'reviews') return;
    initialized.current = true;
    const params = new URLSearchParams(location.search);
    if (params.has('compose') && data.writable) {
      setGuide(false);
      setReview(true);
      setAttach(true);
      editor.current?.focus();
    }

  }, [data, open, parent, room]);
  const [guide, setGuide] = useState(false);
  const reviews = room === 'reviews' && !parent;
  const guideKey = 'rexillar:review-guide:v2:' + (data?.account || 'session');
  useEffect(() => {
    if (!reviews || new URLSearchParams(location.search).has('compose') || new URLSearchParams(location.search).has('thread')) return;
    try { setGuide(localStorage.getItem(guideKey) !== 'done'); }
    catch { setGuide(true); }
  }, [reviews,guideKey]);
  function hideGuide() {
    setGuide(false);
    try { localStorage.setItem(guideKey, 'done'); } catch {}
  }
  const follow = useRef(true);
  const parentId = parent?._id;
  const anchor = useRef(null);
  const latest = useRef(null);
  const focused = useRef(false);
  const reload = useRef(null);
  useEffect(() => { reload.current?.(); }, [revision]);
  useEffect(() => {
    const controller = new AbortController();
    let fetching = false, queued = false;
    async function load() {
      if (fetching) { queued = true; return; }
      fetching = true;
      try {
        const reply = parentId && new URLSearchParams(location.search).get('reply');
        const url = endpoint + '?channel=' + room + (parentId ? '&parentId=' + parentId : '');
        const readPage = async extra => (await fetch(url + extra, {signal:controller.signal,cache:'no-store'})).json();
        const result = await readPage(reply ? '&reply=' + encodeURIComponent(reply) : '');
        if (result.success) {
          for (let n=0; n<older && result.more && result.data.length; n++) {
            const previous=await readPage('&before='+result.data[0]._id);
            if (!previous.success) throw new Error();
            result.data=[...previous.data,...result.data];
            result.more=previous.more;
          }
          if (result.target && !result.data.some(row=>row._id===result.target._id)) result.data.unshift(result.target);
        }
        if (controller.signal.aborted) return;
        if (!result.success) {
          setStream?.(false);
          setData(null);
          setError(result.error || 'Could not load discussion.');
          return;
        }
        setStream?.(Boolean(result.stream));
        const last = result.data.at(-1)?._id;
        if (!follow.current && last && latest.current && last !== latest.current) setMoreBelow(true);
        latest.current=last;
        setData(result);
        setError(old => old.startsWith('Connection interrupted') ? '' : old);
      } catch {
        if (!controller.signal.aborted) setError('Connection interrupted. Refresh to retry.');
      } finally {
        fetching = false;
        if (queued && !controller.signal.aborted) { queued = false; load(); }
      }
    }
    reload.current = load;
    load();
    const catchUp = () => { if (!document.hidden) load(); };
    window.addEventListener('online', catchUp);
    document.addEventListener('visibilitychange',catchUp);
    const timer = setInterval(catchUp, 20000);
    return () => {
      window.removeEventListener('online',catchUp);
      document.removeEventListener('visibilitychange',catchUp);
      reload.current = null;
      clearInterval(timer); controller.abort();
    };
  }, [room, parentId, older, setStream]);
  useEffect(() => {
    if (!list.current || !data) return;
    const reply=parentId && new URLSearchParams(location.search).get('reply');
    const target=reply && document.getElementById('message-'+reply);
    if (target && !focused.current) {
      target.scrollIntoView({block:'center'});
      focused.current=true;
      follow.current=false;
    } else if (anchor.current) {
      list.current.scrollTop=anchor.current.top+list.current.scrollHeight-anchor.current.height;
      anchor.current=null;
    } else if (follow.current) list.current.scrollTop=list.current.scrollHeight;
  }, [data,parentId]);

  async function submit(event) {
    event.preventDefault();
    if (!body.trim() || sending || (tag.trim() && !linked)) return;
    const payload={channel:room,body,githubUrl:tag.trim(),parentId,review:reviews && review,reviewer:review ? reviewer : ''};
    const fingerprint=JSON.stringify(payload);
    if (delivery.current?.fingerprint !== fingerprint) delivery.current={fingerprint,id:crypto.randomUUID()};
    setSending(true);
    setRetrySend(false);
    setError('');
    try {
      const result = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({...payload,clientId:delivery.current.id}),
      }).then(res => res.json());
      if (!result.success) throw new Error(result.error || 'Message failed.');
      toast.success(parent ? 'Reply posted' : review ? 'Review requested' : 'Message posted');
      delivery.current=null; setReview(false); setReviewer('');
      drafts.current.delete(key);
      setAttach(false);
      setCursor(null); setBody('');
      setTag('');
      follow.current = true;
      refresh();
    } catch (reason) { setRetrySend(true); setError(reason.message); }
    finally { setSending(false); }
  }
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col bg-[#101216]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Hash size={18} className={accent} />{parent ? 'Thread' : <>
            {room}
          </>}</h2>
          <p className="mt-1 text-xs text-zinc-400">{room === 'reviews' ? 'Visible to everyone signed in.' : 'Internal discussion · Rexillar'}</p>
        </div>
        {reviews && data?.writable && !guide && <button className="ml-auto rounded-lg border border-white/15 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10" onClick={() => setGuide(true)}>Guide</button>}
        <button aria-label={parent ? 'Close thread' : 'Refresh discussion'} onClick={parent ? close : () => { setError(''); refresh(); }} className="rounded-lg p-2 hover:bg-white/10">
          {parent ? <X size={19}/> : <RefreshCw size={17}/>}
        </button>
      </div>
      {reviews && guide && data?.writable && (
        <section aria-label="Review guide" className="mx-3 mt-3 max-h-[42%] shrink-0 overflow-y-auto rounded-xl border border-[#C8F65D]/20 bg-[#192019] p-4 md:mx-5 md:mt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold text-zinc-100">Get your first review</h3>
            <button onClick={hideGuide} aria-label="Dismiss guide" className="rounded p-1 text-zinc-400 hover:text-white"><X size={16}/></button>
          </div>
          <ol className="my-3 grid gap-2 text-sm text-zinc-300 xl:grid-cols-3 xl:gap-5">
            <li><strong className={accent}>1 · Ask</strong> What should reviewers check?</li>
            <li><strong className={accent}>2 · Link</strong> Add a public Rexillar commit, issue or PR below.</li>
            <li><strong className={accent}>3 · Discuss</strong> Send it, then use Discuss for replies.</li>
          </ol>
          <button className="rounded-lg bg-[#C8F65D] px-3 py-2 text-xs font-bold text-black" onClick={() => { hideGuide(); setReview(true); setAttach(true); editor.current?.focus(); }}>Write a review request</button>
        </section>
      )}
      <div ref={list} onScroll={event => {
        const el = event.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 65;
      }} className="rx-log min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {parent && data && (data.parent || parent.body) && <Message row={data.parent || parent} actions={{room, refresh, writable:data.writable, closeThread:close}}/>}
        {data?.more && <button type="button" className="rx-link w-full py-3 text-center" onClick={()=>{
          anchor.current={top:list.current.scrollTop,height:list.current.scrollHeight};
          follow.current=false;
          setOlder(n=>n+1);
        }}>Load earlier messages</button>}
        {data && <Messages rows={data.data} open={open} actions={{room, refresh, writable:data.writable}}/>}
        {data && !data.data.length && !(reviews && guide && data.writable) && <div className="mx-auto max-w-md px-6 py-12 text-center">
          <GitCommitHorizontal size={32} className={'mx-auto mb-3 ' + accent}/>
          <h3 className="text-lg font-semibold">{parent ? 'Start the discussion' : 'What needs a second look?'}</h3>
          <p className="mt-2 text-sm leading-6 text-zinc-400">{parent ? 'Keep questions and feedback in this thread.' : 'Describe the change and tag a commit. Replies stay together here.'}</p>
          {data.writable && <button className="rx-link" onClick={() => editor.current?.focus()}>{parent ? 'Write the first reply' : 'Write a message'}</button>}
        </div>}
        {!data && !error && <div className="rx-loading" role="status" aria-label="Loading discussion"><i/><i/><i/></div>}
      </div>
      {moreBelow && <button className="rx-link p-2" onClick={()=>{setMoreBelow(false);follow.current=true;list.current.scrollTop=list.current.scrollHeight;}}>New messages ↓</button>}
      {error && <p role="alert" className="px-5 py-2 text-sm text-rose-300">{error} {retrySend && data?.writable && <button className="rx-link" onClick={submit}>Retry send</button>} {!data && <button className="rx-link" onClick={() => { setError(''); refresh(); }}>Retry</button>}</p>}
      {data?.writable && <form onSubmit={submit} className="rx-composer">
        {reviews && (attach || tag) && <div className="flex flex-wrap items-center gap-2 pb-2 text-xs text-zinc-300">
          <label className="flex min-h-8 items-center gap-2"><input type="checkbox" checked={review} disabled={sending} onChange={e=>setReview(e.target.checked)}/>Request review</label>
          {review && data.canMention && <select className="min-w-0 max-w-full rounded bg-zinc-900 p-2" aria-label="Reviewer" value={reviewer} disabled={sending} onChange={e=>setReviewer(e.target.value)}>
            <option value="">Ask the room</option>
            {(directory?.reviewers || []).map(name=><option key={name} value={name}>@{name}</option>)}
          </select>}
        </div>}
        {(attach || tag) && <div className="rx-attachment">
          <GitCommitHorizontal size={18}/>
          <input aria-label="Rexillar commit, issue or pull request" disabled={sending} value={tag}
            maxLength={2048} onChange={e => setTag(e.target.value)} placeholder="GitHub URL or repo@sha"/>
          <button disabled={sending} type="button" aria-label="Remove attachment" onClick={() => { setTag(''); setAttach(false); setReview(false); setReviewer(''); editor.current.focus(); }}><X size={16}/></button>
        </div>}
        {tag.trim() && !linked && <p role="status">Use a Rexillar commit, issue or pull request link.</p>}
        {review && linked?.kind==='issues' && <p role="status">Attach a commit or pull request, or uncheck Request review to discuss an issue.</p>}
        {linked && <p className="rx-valid">{linked.repo} · {linked.kind} {linked.id.slice(0, 8)}</p>}
        {choices.length > 0 && <div role="listbox" aria-label="Rexillar mentions" className="mb-1 border-b border-white/10 pb-1">
          {choices.map((name,index) => <button key={name} type="button" role="option" aria-selected={active === index}
            style={{width:'100%',display:'flex',justifyContent:'space-between',padding:'0 12px',fontSize:14}}
            className="aria-selected:bg-white/10 hover:bg-white/10" onMouseDown={e=>e.preventDefault()}
            onClick={()=>insertMention(name)}>
            <span className="truncate text-lime-200">@{name}</span>
            {name === 'mentor' && <span className="text-xs">Mentors ({directory.mentors})</span>}
          </button>)}
        </div>}
        {token && directory && !choices.length && <p role="status">{'mentor'.startsWith(query) && !directory.mentors
          ? 'No mentors yet. An owner can add mentors in Members.' : 'No matching Rexillar members.'}</p>}
        <div className="rx-write">
          <button type="button" aria-label="Attach GitHub change" aria-expanded={!!(attach || tag)} disabled={sending}
            onClick={e => { setAttach(true); const form = e.currentTarget.form; requestAnimationFrame(() => form.querySelector('input')?.focus()); }}><Paperclip size={19}/></button>
          <textarea ref={editor} aria-label="Message" disabled={sending} rows={1} maxLength={4000} value={body}
            onChange={e => { setBody(e.target.value); setCursor(e.target.selectionStart); setActive(0); }}
            onClick={e => { setCursor(e.currentTarget.selectionStart); setActive(0); }}
            onBlur={e => { if (!e.relatedTarget?.closest('[role="listbox"]')) setCursor(null); }}
            onPaste={e => {
              const value = e.clipboardData.getData('text').trim();
              if (!tag && reviewLink(value)) { e.preventDefault(); setTag(value); }
            }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (choices.length && ['ArrowUp','ArrowDown'].includes(e.key)) {
                e.preventDefault();
                setActive((active + (e.key === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length);
              } else if (choices.length && e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                e.preventDefault(); insertMention(choices[active] || choices[0]);
              } else if (e.key === 'Escape' || ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) setCursor(null);
              else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.form.requestSubmit(); }
            }}
            placeholder={parent ? 'Reply in thread…' : reviews ? 'Ask for a review…' : 'Write a message…'}/>
          <button type="submit" aria-label={parent ? 'Reply' : 'Send'} disabled={!body.trim() || sending || (!!tag.trim() && !linked) || (review && (!linked || linked.kind==='issues'))}>
            {sending ? <span role="status"><span className="sr-only">Sending…</span><LoaderCircle className="animate-spin" size={17}/></span> : <Send size={17}/>}
          </button>
        </div>
      </form>}
      {data && !data.writable && <p className="p-4 text-sm text-zinc-400">Read-only access. Ask a maintainer about posting permissions.</p>}
    </section>
  );
}

function Discussion({ room }) {
  const params = useSearchParams();
  const thread = params.get('thread');
  const reply = params.get('reply');
  const [parent, setParent] = useState(null);
  const [revision, setRevision] = useState(0);
  const [stream, setStream] = useState(false);
  const drafts = useRef(new Map());
  const refresh = useCallback(() => setRevision(value=>value+1), []);
  useRoomUpdates(room, stream, refresh);
  useEffect(() => {
    const restore = () => {
      const id = new URLSearchParams(location.search).get('thread');
      setParent(id && /^[a-f0-9]{24}$/i.test(id) ? { _id:id } : null);
    };
    restore();
    window.addEventListener('popstate',restore);
    return () => window.removeEventListener('popstate',restore);
  }, [room, thread]);
  function open(row) {
    const url = new URL(location.href);
    url.searchParams.delete('compose');
    url.searchParams.delete('reply');
    url.searchParams.set('thread',row._id);
    window.history.pushState(null,'',url);
    setParent(row);
  }
  function close() {
    setParent(null);
    const url = new URL(location.href);
    url.searchParams.delete('thread');
    url.searchParams.delete('reply');
    window.history.replaceState(null,'',url);
  }
  const shared = {drafts,room,revision,refresh};
  return (
    <div className="rx-discussion flex h-[calc(100dvh-11rem)] min-h-[400px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101216] text-zinc-100 md:h-[calc(100dvh-8rem)]">
      <div className="flex min-h-0 flex-1">
        <div className={'min-w-0 flex-1 ' + (parent ? 'hidden lg:block' : '')}>
          <Feed {...shared} open={open} setStream={setStream}/>
        </div>
        {parent && <aside className="w-full min-w-0 border-l border-white/10 lg:w-[42%]">
          <Feed key={parent._id + ':' + (reply || '')} {...shared} parent={parent} close={close}/>
        </aside>}
      </div>
    </div>
  );
}

export default function WorkstreamRoom({ room = 'team-work' }) {
  return <AppShell wide><Suspense fallback={<p role="status">Loading discussion…</p>}>
    <Discussion key={room} room={room}/>
  </Suspense></AppShell>;
}
