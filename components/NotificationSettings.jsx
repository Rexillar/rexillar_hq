'use client';

import { useEffect, useState } from 'react';

const endpoint = '/api/rexillar/notification-preferences';

export default function NotificationSettings() {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal:controller.signal, cache:'no-store' }).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (controller.signal.aborted) return;
      const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setForm(result.stored ? result.data : { ...result.data, timeZone:localZone || result.data.timeZone });
    }).catch(() => {
      if (!controller.signal.aborted) setError('Notification settings unavailable.');
    });
    return () => controller.abort();
  }, []);

  function setField(field, value) {
    setForm(previous => ({ ...previous, [field]:value }));
    setStatus('');
    setError('');
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const response = await fetch(endpoint, {
        method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setForm(result.data);
      setStatus(result.quietNow ? 'Saved. Quiet hours are active now.' : 'Saved notification settings.');
    } catch (reason) {
      setError(reason.message || 'Could not save notification settings.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="space-y-3 border-b border-white/10 py-5 text-sm text-zinc-300">
    <h2>Notifications</h2>
    <p>Browser push is unavailable. These settings are saved to your account for when it becomes available.</p>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {form && <form onSubmit={save}>
      <fieldset disabled={saving} className="space-y-3">
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.quietEnabled}
          onChange={event => setField('quietEnabled', event.target.checked)}/> Quiet hours</label>
        {form.quietEnabled && <div className="flex flex-wrap gap-3">
          <label className="grid gap-1">Start<input type="time" className="input" value={form.quietStart}
            onChange={event => setField('quietStart', event.target.value)} required/></label>
          <label className="grid gap-1">End<input type="time" className="input" value={form.quietEnd}
            onChange={event => setField('quietEnd', event.target.value)} required/></label>
          <label className="grid gap-1">Time zone<input className="input" value={form.timeZone} maxLength={100}
            onChange={event => setField('timeZone', event.target.value)} required/></label>
        </div>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.hideSender}
          onChange={event => setField('hideSender', event.target.checked)}/> Hide sender on lock-screen notifications</label>
        <button type="submit" className="btn btn-secondary">{saving ? 'Saving…' : 'Save notification settings'}</button>
      </fieldset>
    </form>}
  </section>;
}
