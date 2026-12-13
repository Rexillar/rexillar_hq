'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function RepositorySelection() {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState([]);
  const [loadingOrg, setLoadingOrg] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadingOrg(true);
    try {
      const url = '/api/rexillar/connection';
      const response = await fetch(url, { credentials: 'include' });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      setData(result.data);
      setSelected(result.data.selectedRepositories || []);
    } catch (error) {
      toast.error(error.message || 'Could not load Rexillar repositories.');
    } finally {
      setLoadingOrg(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggle = name => setSelected(current => (current.includes(name) ? current.filter(v => v !== name) : [...current, name]));

  async function save() {
    setSaving(true);
    try {
      const response = await fetch('/api/rexillar/connection', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ repositories: selected }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      toast.success('Rexillar repository selection saved');
      await load();
    } catch (error) {
      toast.error(error.message || 'Could not save repository access.');
    } finally {
      setSaving(false);
    }
  }

  if (!data?.canManage) return null;
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Rexillar repositories</CardTitle>
          <CardDescription>
            Choose which Rexillar repositories power HQ.
          </CardDescription>
        </div>
        {data && <Badge tone={data.configured ? 'success' : 'neutral'}>{data.configured ? 'Authenticated' : 'Public reads'}</Badge>}
      </CardHeader>
      <CardContent className="space-y-4">
        <Button variant="secondary" size="sm" onClick={load} disabled={loadingOrg}>
          <RefreshCw size={13} className={loadingOrg ? 'animate-spin' : ''} /> Refresh repositories
        </Button>
        {data.repositoryError && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {data.repositoryError}
              </p>
            )}

            <div className="max-h-[260px] divide-y divide-white/[0.06] overflow-y-auto rounded-lg border border-white/[0.08] bg-[#0C0D10]">
              {data.repositories.length ? (
                data.repositories.map(repo => (
                  <label key={repo.name} className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-white/[0.03]">
                    <span className="flex items-center gap-2.5">
                      <input type="checkbox" checked={selected.includes(repo.name)} onChange={() => toggle(repo.name)} />
                      <span className="font-mono font-medium text-zinc-100">{repo.name}</span>
                    </span>
                    <Badge tone={repo.private ? 'warning' : 'neutral'}>{repo.private ? 'Private' : 'Public'}</Badge>
                  </label>
                ))
              ) : (
                <p className="p-4 text-xs text-zinc-500">No repositories found for this organization.</p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-zinc-500">{selected.length} repositories selected</span>
              <Button variant="primary" size="sm" disabled={saving || !selected.length} onClick={save}>
                <Check size={14} /> {saving ? 'Saving & Syncing…' : 'Save and sync'}
              </Button>
            </div>

      </CardContent>
    </Card>
  );
}
