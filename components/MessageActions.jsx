'use client';

import { useRef, useState } from 'react';
import { Copy, MoreHorizontal, Pencil, Trash2, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

export default function MessageActions({row, room, refresh, closeThread}) {
  const dialog = useRef(null);
  const [mode, setMode] = useState('menu');
  const [draft, setDraft] = useState('');
  const [version, setVersion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editing = mode === 'edit';
  const personal = mode === 'me';
  const action = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-white/10 focus-visible:outline-lime-300';

  async function save() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/rexillar/messages', {
        method: editing ? 'PATCH' : 'DELETE',
        headers: {'Content-Type':'application/json'},
        body:JSON.stringify({channel:room,id:row._id,parentId:row.parentId || null,
          ...(editing ? {body:draft, editedAt:version} : {scope:mode})}),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      dialog.current?.close();
      toast.success(editing ? 'Message edited' : personal ? 'Deleted for you' : 'Message deleted');
      if (personal && !row.parentId) closeThread?.();
      refresh();
    } catch (reason) {
      setError(reason.message || 'Could not update message. Try again.');
    } finally { setBusy(false); }
  }

  return <>
    <button className="float-right grid h-10 w-10 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
      aria-label="Message actions" aria-haspopup="dialog" onClick={()=>{
        setDraft(row.body); setVersion(row.editedAt || null); setMode('menu'); setError('');
        dialog.current.showModal();
      }}><MoreHorizontal size={19}/></button>
    <dialog ref={dialog} aria-label="Message actions" onClose={()=>{setMode('menu');setDraft('');}} onCancel={e=>{if(busy)e.preventDefault();}}
      className="fixed inset-0 mx-auto mb-0 mt-auto w-full max-w-md rounded-t-2xl border border-white/10 bg-[#191c21] p-4 text-zinc-100 shadow-2xl backdrop:bg-black/65 sm:my-auto sm:rounded-2xl">
      <h3 className="mb-3 px-2 text-base font-semibold">{mode === 'menu' ? 'Message actions' : editing ? 'Edit message' : personal ? 'Delete for me?' : 'Delete for everyone?'}</h3>
      {mode === 'menu' ? <>
        {!row.deletedAt && <button className={action} onClick={async()=>{
          try { await navigator.clipboard.writeText(row.body); dialog.current.close(); toast.success('Message copied'); }
          catch { setError('Clipboard unavailable. Select the message text to copy it.'); }
        }}><Copy size={17}/>Copy</button>}
        {row.canEdit && <button className={action} onClick={()=>setMode('edit')}><Pencil size={17}/>Edit</button>}
        <button className={action} onClick={()=>setMode('me')}><EyeOff size={17}/>Delete for me</button>
        {row.canRemove && <button className={action+' text-red-300'} onClick={()=>setMode('everyone')}><Trash2 size={17}/>Delete for everyone</button>}
      </> : editing ?
        <textarea aria-label="Edit message" value={draft} disabled={busy} maxLength={4000} rows={5}
          onChange={e=>setDraft(e.target.value)}
          className="w-full rounded-xl border border-white/20 bg-black/20 p-3 text-base text-white"/> :
        <p className="px-2 text-sm text-zinc-300">{personal ?
          (row.parentId ? 'Only you will stop seeing this reply.' : 'This message and its thread will be hidden only for you.') :
          'The text and attachment will be removed for everyone. Replies will remain. This cannot be undone.'}</p>}
      {error && <p role="alert" className="p-2 text-sm text-red-300">{error}</p>}
      <div className="mt-4 flex justify-end gap-3 border-t border-white/10 pt-3">
        <button className="min-h-11 px-3 text-sm" disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
        {mode !== 'menu' && <button className={'min-h-11 rounded-lg px-4 text-sm font-semibold text-black '+(editing?'bg-lime-300':'bg-red-300')}
          disabled={busy || (editing && (!draft.trim() || draft.trim() === row.body))} onClick={save}>
          {busy ? 'Saving…' : editing ? 'Save changes' : personal ? 'Delete for me' : 'Delete for everyone'}
        </button>}
      </div>
    </dialog>
  </>;
}
