'use client';

import { useEffect, useRef, useState } from 'react';
import { LockKeyhole, ExternalLink, ListChecks, StickyNote, Plus, Check, X, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import * as Dialog from '@radix-ui/react-dialog';
import SheetGrip from '@/components/SheetGrip';

const statuses = {
  TODO: 'Todo',
  IN_PROGRESS: 'In progress',
  BLOCKED: 'Blocked',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};

async function requestData(url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (response.status === 401) throw new Error('Your session expired. Sign in again to continue.');
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Please try again.');
  return result.data;
}

function githubLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'github.com' ? url.href : '';
  } catch {
    return '';
  }
}

function PrivatePanel({ active, open, setOpen, endpoint, isNotes = false }) {
  const [items, setItems] = useState(null);
  const [draft, setDraft] = useState('');
  const [link, setLink] = useState('');
  const [pending, setPending] = useState(null);
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  const taskCapture = useRef(null);

  useEffect(() => {
    let mounted = true;
    requestData(endpoint).then(
      data => { if (mounted) setItems(data); },
      error => { if (mounted) setFailure(error.message); },
    );
    return () => { mounted = false; };
  }, [endpoint, attempt]);

  async function create(event) {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    const url = link.trim();
    if (isNotes && url && !githubLink(url)) {
      setFailure('Enter an HTTPS GitHub link.');
      return;
    }
    setPending('create');
    setFailure('');
    try {
      if (!isNotes && taskCapture.current?.name !== value) {
        taskCapture.current = { name: value, captureId: crypto.randomUUID() };
      }
      const record = await requestData(endpoint, 'POST', isNotes ? { text: value, githubUrl: url } : taskCapture.current);
      setItems(current => [record, ...current.filter(item => item._id !== record._id)]);
      taskCapture.current = null;
      setDraft('');
      setLink('');
      setOpen(false);
      toast.success(isNotes ? 'Private note saved' : 'Private task added');
    } catch (error) {
      toast.error(error.message);
      setFailure(error.message);
    } finally {
      setPending(null);
    }
  }

  async function updateStatus(task, status) {
    setPending(task._id);
    setFailure('');
    try {
      const saved = await requestData(endpoint + '/' + task._id, 'PUT', {
        status,
        ...(status !== 'DONE' && { completedAt: null }),
      });
      setItems(current => current.map(item => (item._id === saved._id ? saved : item)));
      toast.success(status === 'DONE' ? 'Task completed' : 'Task status updated');
    } catch (error) {
      toast.error(error.message);
      setFailure(error.message);
    } finally {
      setPending(null);
    }
  }

  const label = isNotes ? 'note' : 'task';
  const Icon = isNotes ? StickyNote : ListChecks;
  if (!active) return null;
  return <section aria-label={isNotes ? 'Notes' : 'Tasks'}>
    {!open && failure && <p role="alert" className="rx-muted">{failure} <button className="rx-link" onClick={() => { setFailure(''); setAttempt(n => n + 1); }}>Retry</button></p>}
    {!items && !failure && <div className="rx-loading" role="status" aria-label="Loading personal items"><i/><i/></div>}
    {items?.length === 0 && <div className="rx-empty">
      <div className="rx-paper" aria-hidden="true"><Icon size={26}/><i/><i/></div>
      <h2>{isNotes ? 'Keep a thought for later' : 'What’s your next step?'}</h2>
      <p>{isNotes ? 'Save a decision or a useful GitHub link here.' : 'Save a follow-up for your next review.'}</p>
      <button className="rx-link" onClick={() => setOpen(true)}>Create your first {label}</button>
    </div>}
    {items?.map(item => isNotes ? <article key={item._id} className="rx-note">
      {item.createdAt && <time>{new Date(item.createdAt).toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' })}</time>}
      <p>{item.text}</p>
      {githubLink(item.githubUrl) && <a href={githubLink(item.githubUrl)} className="rx-link" target="_blank" rel="noreferrer">Open on GitHub <ExternalLink size={14}/></a>}
    </article> : <div className="rx-row rx-task" key={item._id}>
      <button role="checkbox" aria-checked={item.status === 'DONE'} aria-label={item.name} disabled={!!pending}
        onClick={() => updateStatus(item, item.status === 'DONE' ? 'TODO' : 'DONE')}><span>{item.status === 'DONE' && <Check size={15}/>}</span></button>
      <span>{item.name}</span>
      <select aria-label={'Status for ' + item.name} disabled={!!pending} value={item.status} onChange={e => updateStatus(item, e.target.value)}>
        {Object.entries(statuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>)}
    <Dialog.Root open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="rx-overlay"/>
        <Dialog.Content className="rx-sheet">
          <SheetGrip dismiss={() => { if (!pending) setOpen(false); }}/>
          <div className="rx-between"><Dialog.Title>New {label}</Dialog.Title><Dialog.Close aria-label="Close editor" disabled={!!pending}><X size={19}/></Dialog.Close></div>
          <Dialog.Description>Only you can see this {label}.</Dialog.Description>
          <form onSubmit={create}>
            {isNotes ? <>
              <textarea disabled={!!pending} autoFocus aria-label="Note" placeholder="Write a note…" rows={5} maxLength={4000} value={draft} onChange={e => setDraft(e.target.value)}/>
              <label htmlFor="note-url"><Link2 size={16}/>GitHub link (optional)</label>
              <input id="note-url" type="url" aria-label="GitHub link" placeholder="https://github.com/…" value={link} onChange={e => setLink(e.target.value)}/>
            </> : <input disabled={!!pending} autoFocus aria-label="Task" placeholder="What needs doing?" maxLength={240} value={draft} onChange={e => setDraft(e.target.value)}/>}
            {failure && <p role="alert">{failure}</p>}
            <button className="rx-primary" disabled={!items || !!pending || !draft.trim()}>{pending ? 'Saving…' : isNotes ? 'Save note' : 'Add task'}</button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </section>;
}

export default function PersonalPage() {
  const [notes, setNotes] = useState(false);
  const [open, setOpen] = useState(false);
  const swipe = useRef(null);
  useEffect(() => {
    function capture() {
      if (location.hash === '#new-task') {
        setNotes(false);
        setOpen(true);
        history.replaceState(history.state, '', location.pathname + location.search);
      }
    }
    capture();
    window.addEventListener('hashchange', capture);
    return () => window.removeEventListener('hashchange', capture);
  }, []);
  return <AppShell><main className="rx-page rx-private"
    onTouchStart={event => {
      swipe.current = !open && event.touches.length === 1 && !event.target.closest('button,select,input,textarea,a') ? event.touches[0] : null;
    }}
    onTouchEnd={event => {
      if (!swipe.current || open) return;
      const dx = event.changedTouches[0].clientX - swipe.current.clientX;
      const dy = event.changedTouches[0].clientY - swipe.current.clientY;
      swipe.current = null;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 2) setNotes(dx < 0);
    }}>
    <header className="rx-between rx-private-head">
      <div><h1>Personal</h1><p><LockKeyhole size={13}/>Only you can see this</p></div>
      <button className="rx-primary" onClick={() => setOpen(true)}><Plus size={18}/>New {notes ? 'note' : 'task'}</button>
    </header>
    <div className="rx-tabs">
      <button aria-pressed={!notes} onClick={() => setNotes(false)}><ListChecks size={18}/>Tasks</button>
      <button aria-pressed={notes} onClick={() => setNotes(true)}><StickyNote size={17}/>Notes</button>
    </div>
    <PrivatePanel active={!notes} open={open} setOpen={setOpen} endpoint="/api/tasks"/>
    <PrivatePanel active={notes} open={open} setOpen={setOpen} endpoint="/api/personal/notes" isNotes/>
  </main></AppShell>;
}
