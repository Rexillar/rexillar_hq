'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const roleLabels = { VIEWER: 'Member (viewer)', CONTRIBUTOR: 'Contributor', MAINTAINER: 'Maintainer', ADMIN: 'Owner' };
const ROLES = Object.keys(roleLabels);

function admissionTone(status) {
  if (status === 'ADMITTED') return 'success';
  if (status === 'REVOKED') return 'danger';
  return 'warning';
}

export default function MembersPage() {
  const [members, setMembers] = useState([]);
  const [currentRole, setCurrentRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isAdmin = currentRole === 'ADMIN';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hq/members', { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not load members.');
      setMembers(json.data || []);
      setCurrentRole(json.currentRole || '');
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function updateMember(memberId, patch, successMsg) {
    const prev = members;
    setMembers(curr => curr.map(m => (m._id === memberId ? { ...m, ...patch } : m)));
    try {
      const res = await fetch('/api/hq/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ memberId, ...patch }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Update failed.');
      toast.success(successMsg);
    } catch (err) {
      setMembers(prev);
      toast.error(err.message);
    }
  }

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              STATION 6 · COMMUNITY &amp; ACCESS GOVERNANCE
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Members</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Members can read. Contributors can discuss reviews. Maintainers can sync work. Owners manage access. Private repositories also require GitHub permission.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </Button>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading && !members.length ? (
          <div className="space-y-2">
            <div className="hq-skeleton" />
            <div className="hq-skeleton" />
          </div>
        ) : members.length ? (
          <Card>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {members.map(member => (
                <div
                  key={member._id}
                  className="grid grid-cols-1 items-center gap-3 px-5 py-4 md:grid-cols-12"
                >
                  <div className="min-w-0 md:col-span-4">
                    <div className="text-sm font-semibold text-zinc-100">
                      {member.githubLogin ? `@${member.githubLogin}` : 'Workspace User'}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">
                      {member.skills.length ? member.skills.join(', ') : 'No skills listed'}
                    </div>
                    {member.admissionStatus === 'ADMITTED' && member.githubLogin && (isAdmin ?
                      <label className="mt-2 flex items-center gap-2 text-xs text-zinc-300">
                        <input type="checkbox" checked={Boolean(member.isMentor)}
                          aria-label={`Mentor for @${member.githubLogin}`}
                          onChange={e => updateMember(member._id, {isMentor:e.target.checked}, 'Mentor tag updated')} />
                        Mentor · @mentor
                      </label> : member.isMentor && <span className="text-xs text-lime-300">Mentor</span>)}
                  </div>
                  <div className="md:col-span-2">
                    <Badge tone={admissionTone(member.admissionStatus)}>{member.admissionStatus}</Badge>
                  </div>
                  <div className="md:col-span-2">
                    {isAdmin ? (
                      <select
                        aria-label={`Role for ${member.githubLogin || member._id}`}
                        className="h-8 rounded-md border border-white/[0.1] bg-[#0C0D10] px-2 text-xs text-zinc-100"
                        value={member.role}
                        onChange={e => updateMember(member._id, { role: e.target.value }, `Role updated to ${roleLabels[e.target.value] || e.target.value}`)}
                      >
                        {member.role === 'MENTOR' && <option value="MENTOR">Mentor (legacy)</option>}
                        {ROLES.map(r => <option key={r} value={r}>{roleLabels[r]}</option>)}
                      </select>
                    ) : (
                      <Badge tone="neutral">{roleLabels[member.role] || member.role}</Badge>
                    )}
                  </div>
                  <div className="text-xs text-zinc-400 md:col-span-2">
                    {member.openTasks} internal · {member.openGitHub} GitHub
                  </div>
                  <div className="flex justify-end gap-2 md:col-span-2">
                    {isAdmin && member.admissionStatus !== 'ADMITTED' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => updateMember(member._id, { admissionStatus: 'ADMITTED' }, 'Member admitted')}
                      >
                        Admit
                      </Button>
                    )}
                    {isAdmin && member.admissionStatus === 'ADMITTED' && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => updateMember(member._id, { admissionStatus: 'REVOKED' }, 'Access revoked')}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : (
          <Card className="p-6">
            <h2 className="text-base font-semibold text-zinc-100">No workspace members yet</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Pending sign-ins appear here for explicit administrator admission.
            </p>
          </Card>
        )}
      </main>
    </AppShell>
  );
}
