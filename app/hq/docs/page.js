'use client';

import useWorkspaceRepo from '@/lib/use-workspace-repo';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Code,
  Download,
  ExternalLink,
  FileText,
  GitPullRequest,
  Heading2,
  List,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const TEMPLATES = {
  ADR: {
    path: 'docs/decisions/ADR-NEW.md',
    content: `# ADR-XXX: Decision Title\n\n## Status\nProposed\n\n## Context\nDescribe the engineering problem and constraints.\n\n## Decision\nState the chosen architecture or implementation path.\n\n## Consequences\nList positive outcomes, trade-offs, and rollback plan.\n`,
  },
  RUNBOOK: {
    path: 'docs/engineering/RUNBOOK-NEW.md',
    content: `# Operational Runbook\n\n## Scope\nAffected services and environments.\n\n## Diagnostics\n- Check health endpoint\n- Inspect logs\n\n## Remediation\nStep-by-step recovery actions.\n`,
  },
  API: {
    path: 'docs/engineering/API_REFERENCE.md',
    content: `# API Reference\n\n## Endpoints\n\n### \`GET /api/hq/...\n\n- **Auth:** Session required\n- **Response:** JSON\n`,
  },
};

function computeLineDiff(baseText, nextText) {
  const a = (baseText || '').split('\n');
  const b = (nextText || '').split('\n');
  const max = Math.max(a.length, b.length);
  const rows = [];
  for (let i = 0; i < max; i++) {
    const left = a[i];
    const right = b[i];
    if (left === right) {
      rows.push({ type: 'same', line: right ?? '' });
    } else {
      if (left !== undefined) rows.push({ type: 'del', line: left });
      if (right !== undefined) rows.push({ type: 'add', line: right });
    }
  }
  return rows;
}

function renderMarkdownPreview(md) {
  return (md || '')
    .split('\n')
    .map((line, idx) => {
      if (line.startsWith('### ')) return <h3 key={idx} className="mt-4 text-sm font-semibold text-zinc-100">{line.slice(4)}</h3>;
      if (line.startsWith('## ')) return <h2 key={idx} className="mt-5 border-b border-white/[0.06] pb-1 text-base font-semibold text-zinc-100">{line.slice(3)}</h2>;
      if (line.startsWith('# ')) return <h1 key={idx} className="text-xl font-semibold tracking-tight text-zinc-100">{line.slice(2)}</h1>;
      if (line.startsWith('- ')) return <li key={idx} className="ml-4 list-disc text-sm text-zinc-300">{line.slice(2)}</li>;
      if (line.trim() === '') return <div key={idx} className="h-2" />;
      return <p key={idx} className="text-sm leading-relaxed text-zinc-300">{line}</p>;
    });
}

export default function DocsStationPage() {
  const [data, setData] = useState(null);
  const [repo, setRepo] = useWorkspaceRepo();
  const [filePath, setFilePath] = useState('README.md');
  const [content, setContent] = useState('');
  const [mode, setMode] = useState('split'); // split | markdown | richtext | diff
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  const editor = useEditor({
    extensions: [StarterKit],
    content: '',
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'prose prose-invert max-w-none min-h-[380px] p-4 text-sm text-zinc-200 focus:outline-none',
      },
    },
  });

  const load = useCallback(async (targetRepo = repo, targetPath = filePath) => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ repo: targetRepo, path: targetPath });
      const res = await fetch(`/api/hq/docs?${q}`, { credentials: 'include' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not load documentation.');
      setData(json.data);
      const initialContent = json.data.draft?.content ?? json.data.liveContent ?? '';
      setContent(initialContent);
      if (editor) {
        editor.commands.setContent(`<pre>${initialContent.replace(/</g, '&lt;')}</pre>`);
      }
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [repo, filePath, editor]);

  useEffect(() => { load(repo, filePath); }, [load, repo, filePath]);

  const filteredFiles = useMemo(() => {
    const files = data?.files || [];
    const q = search.trim().toLowerCase();
    return q ? files.filter(f => f.toLowerCase().includes(q)) : files;
  }, [data?.files, search]);

  const diffRows = useMemo(
    () => computeLineDiff(data?.liveContent || '', content),
    [data?.liveContent, content],
  );

  async function saveDraft() {
    setSaving(true);
    try {
      const res = await fetch('/api/hq/docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          repository: repo,
          filePath,
          title: filePath.split('/').pop(),
          content,
          baseSha: data?.liveSha || '',
          status: 'DRAFT',
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not save draft.');
      toast.success('Draft saved in Rexillar HQ');
      await load(repo, filePath);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function publishPr() {
    setPublishing(true);
    try {
      const res = await fetch('/api/hq/docs/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          repository: repo,
          filePath,
          content,
          baseSha: data?.liveSha || '',
          prTitle: `docs: update ${filePath}`,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Publish failed.');
      toast.success(`Opened PR #${json.data.prNumber} on GitHub`);
      await load(repo, filePath);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(false);
    }
  }

  function applyTemplate(key) {
    const tpl = TEMPLATES[key];
    if (!tpl) return;
    setFilePath(tpl.path);
    setContent(tpl.content);
    toast.success(`Loaded ${key} template (${tpl.path})`);
  }

  function exportMarkdown() {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filePath.split('/').pop() || 'document.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell repository={repo}>
      <main className="space-y-5">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              GIT-NATIVE DOCUMENTATION STATION · /HQ/DOCS
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">Documentation</h1>
            <p className="mt-1 text-xs text-zinc-400">
              Edit repository Markdown, inspect Git diffs, and publish via Pull Request.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data?.availableRepos?.length > 0 && (
              <select
                aria-label="Select repository"
                className="h-8 rounded-lg border border-white/[0.1] bg-[#14161B] px-2.5 text-xs text-zinc-100"
                value={repo}
                onChange={e => { setRepo(e.target.value); setFilePath('README.md'); }}
              >
                {data.availableRepos.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
            <Button variant="secondary" size="sm" onClick={exportMarkdown}>
              <Download size={14} /> Export .md
            </Button>
            <Button variant="secondary" size="sm" onClick={saveDraft} disabled={saving}>
              <Save size={14} /> {saving ? 'Saving…' : 'Save draft'}
            </Button>
            <Button variant="primary" size="sm" onClick={publishPr} disabled={publishing}>
              <GitPullRequest size={14} /> {publishing ? 'Opening PR…' : 'Publish PR'}
            </Button>
          </div>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: File Tree & Templates */}
          <Card className="h-fit lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-xs uppercase tracking-wider text-zinc-400">Repository Docs</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => load(repo, filePath)} aria-label="Refresh files">
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 p-3">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  className="h-8 w-full rounded-md border border-white/[0.08] bg-[#0C0D10] pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500"
                  placeholder="Filter /docs..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              <div className="max-h-[300px] space-y-0.5 overflow-y-auto">
                {filteredFiles.map(path => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => setFilePath(path)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-[11px] transition ${
                      path === filePath
                        ? 'bg-[#C8F65D]/15 text-[#C8F65D]'
                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                    }`}
                  >
                    <FileText size={12} className="shrink-0" />
                    <span className="truncate">{path}</span>
                  </button>
                ))}
              </div>

              <div className="border-t border-white/[0.06] pt-3">
                <p className="mb-2 font-mono text-[10px] uppercase text-zinc-500">Templates</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(TEMPLATES).map(key => (
                    <Button key={key} variant="secondary" size="sm" onClick={() => applyTemplate(key)}>
                      <Plus size={12} /> {key}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Center: Editor + Preview + Diff */}
          <Card className="overflow-hidden lg:col-span-6">
            <CardHeader className="flex-wrap gap-2 py-3">
              <div className="flex items-center gap-2">
                <code className="font-mono text-xs text-[#C8F65D]">{filePath}</code>
                {data?.draft && <Badge tone="warning">{data.draft.status}</Badge>}
              </div>
              <div className="flex gap-1">
                {[
                  ['split', 'Split'],
                  ['markdown', 'Markdown'],
                  ['richtext', 'Rich Text'],
                  ['diff', 'Git Diff'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMode(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                      mode === id ? 'bg-[#C8F65D] text-[#0C0D10]' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </CardHeader>

            {mode === 'richtext' && editor && (
              <div className="flex items-center gap-1 border-b border-white/[0.06] bg-[#101216] px-3 py-1.5">
                <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleBold().run()} aria-label="Bold">
                  <Bold size={13} />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} aria-label="Heading">
                  <Heading2 size={13} />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleBulletList().run()} aria-label="Bullet list">
                  <List size={13} />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleCodeBlock().run()} aria-label="Code block">
                  <Code size={13} />
                </Button>
              </div>
            )}

            <div className="min-h-[460px]">
              {mode === 'split' && (
                <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-2 md:divide-x md:divide-y-0">
                  <textarea
                    aria-label="Markdown source"
                    className="min-h-[460px] w-full resize-none bg-[#0C0D10] p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:outline-none"
                    value={content}
                    onChange={e => setContent(e.target.value)}
                  />
                  <div className="max-h-[460px] overflow-y-auto bg-[#14161B] p-4">
                    {renderMarkdownPreview(content)}
                  </div>
                </div>
              )}
              {mode === 'markdown' && (
                <textarea
                  aria-label="Markdown source"
                  className="min-h-[460px] w-full resize-none bg-[#0C0D10] p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:outline-none"
                  value={content}
                  onChange={e => setContent(e.target.value)}
                />
              )}
              {mode === 'richtext' && <EditorContent editor={editor} />}
              {mode === 'diff' && (
                <div className="max-h-[460px] overflow-auto bg-[#0C0D10] p-3 font-mono text-[11px]">
                  {diffRows.map((row, idx) => (
                    <div
                      key={idx}
                      className={
                        row.type === 'add'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : row.type === 'del'
                            ? 'bg-red-500/15 text-red-300'
                            : 'text-zinc-500'
                      }
                    >
                      <span className="mr-2 inline-block w-3 select-none">
                        {row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '}
                      </span>
                      {row.line || ' '}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Right: Governance & Audit Inspector */}
          <Card className="h-fit lg:col-span-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-zinc-400">
                <ShieldCheck size={14} className="text-[#C8F65D]" /> Governance
              </CardTitle>
              {data?.liveUrl && (
                <a href={data.liveUrl} target="_blank" rel="noreferrer" className="text-xs text-[#C8F65D] hover:underline">
                  <ExternalLink size={13} />
                </a>
              )}
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-1.5 rounded-lg border border-white/[0.07] bg-[#0C0D10] p-3">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Role</span>
                  <span className="font-mono text-zinc-200">{data?.role || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Base SHA</span>
                  <span className="font-mono text-zinc-200">{data?.liveSha ? data.liveSha.slice(0, 7) : 'new file'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">PR Publish</span>
                  <span className="font-mono text-zinc-200">{data?.writeCapable ? 'Enabled' : 'Read-only'}</span>
                </div>
                {data?.draft?.prUrl && (
                  <a
                    href={data.draft.prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-semibold text-[#C8F65D] hover:underline"
                  >
                    Open PR #{data.draft.prNumber} <ExternalLink size={12} />
                  </a>
                )}
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] uppercase text-zinc-500">Audit Log</p>
                <div className="max-h-[240px] space-y-2 overflow-y-auto">
                  {(data?.audits || []).length ? (
                    data.audits.map(a => (
                      <div key={a._id} className="rounded border border-white/[0.06] bg-[#0C0D10] p-2">
                        <div className="flex justify-between font-mono text-[10px]">
                          <span className="text-[#C8F65D]">{a.action}</span>
                          <span className="text-zinc-500">{a.outcome}</span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-zinc-300">{a.filePath}</div>
                      </div>
                    ))
                  ) : (
                    <p className="text-zinc-500">No documentation events yet.</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </AppShell>
  );
}
