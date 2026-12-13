'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import DocumentBrowser, { useDocumentBase } from '@/components/DocumentBrowser';
import { LoadingRows } from '@/components/WorkspaceLoading';
import { documentLink } from '@/lib/documentation';
import { validateDocPath } from '@/lib/docs-path';

import { useEffect, useMemo, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Code,
  Download,
  ExternalLink,
  GitPullRequest,
  Heading2,
  List,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import AppShell from '@/components/AppShell';
import MarkdownViewer from '@/components/MarkdownViewer';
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

export default function DocsStationPage() {
  const params = useSearchParams();
  const router = useRouter();
  const requestedRepo = params.get('repo') || '';
  const requestedPath = params.get('path') || '';
  const [data, setData] = useState(null);
  const [template, setTemplate] = useState(null);
  const [content, setContent] = useState('');
  const [mode, setMode] = useState('viewer');
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const repo = data?.repoName || requestedRepo;
  const base = useDocumentBase(repo);
  const filePath = template?.path || data?.filePath || '';
  const manager = ['ADMIN', 'MAINTAINER'].includes(data?.role);
  const editable = Boolean(manager && validateDocPath(filePath) && (template || !data?.fileError || data?.draft));
  const dirty = Boolean(template) || content !== (data?.draft?.content ?? data?.liveContent ?? '');
  const confirmLeave = () => !saving && !publishing && (!dirty || window.confirm('Discard unsaved changes?'));
  const reload = () => setVersion(n => n + 1);
  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    editorProps: { attributes: { class: 'prose prose-invert max-w-none min-h-[380px] p-4 text-sm text-zinc-200 focus:outline-none' } },
    onUpdate: ({ editor }) => setContent(editor.getText()),
  });

  useEffect(() => {
    if (mode === 'richtext' && editor) {
      editor.commands.setContent('<pre>' + content.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>', { emitUpdate: false });
    }
    // Initialize the editor when entering rich text mode, without resetting the caret on input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, mode]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ repo: requestedRepo, path: requestedPath });
    setLoading(true);
    setTemplate(null);
    setError('');
    setMode('viewer');
    fetch('/api/hq/docs?' + params, { signal: controller.signal, cache: 'no-store' })
      .then(res => res.json())
      .then(json => {
        if (controller.signal.aborted) return;
        if (!json.success) throw new Error(json.error || 'Could not load documentation.');
        setData(json.data);
        setContent(json.data.draft?.content ?? json.data.liveContent ?? '');
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(err.message);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [requestedRepo, requestedPath, version]);

  function refreshCurrent() {
    if (template) router.push(documentLink(base, filePath));
    else reload();
  }

  const diffRows = useMemo(
    () => mode === 'diff' ? computeLineDiff(template ? '' : data?.liveContent || '', content) : [],
    [mode, template, data?.liveContent, content],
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
          baseSha: template ? '' : data?.liveSha || '',
          status: 'DRAFT',
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not save draft.');
      toast.success('Draft saved in Rexillar HQ');
      refreshCurrent();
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
          baseSha: template ? '' : data?.liveSha || '',
          prTitle: `docs: update ${filePath}`,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Publish failed.');
      toast.success(`Opened PR #${json.data.prNumber} on GitHub`);
      refreshCurrent();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(false);
    }
  }

  function applyTemplate(key) {
    const tpl = TEMPLATES[key];
    if (!tpl) return;
    if (data.files.includes(tpl.path)) { toast.error('A file already exists at ' + tpl.path); return; }
    if (!confirmLeave()) return;
    setTemplate(tpl);
    setMode('markdown');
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
    <AppShell repository={repo} wide>
      <main className="min-w-0 space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Documentation</h1>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {data?.availableRepos?.length > 0 && (
              <select aria-label="Select repository"
                className="h-10 min-w-0 max-w-full rounded-lg border border-white/10 bg-[#14161B] px-3 text-sm text-zinc-100"
                value={repo} disabled={loading}
                onChange={e => { if (confirmLeave()) router.push('/hq/docs?repo=' + encodeURIComponent(e.target.value)); }}>
                {data.availableRepos.map(name => <option key={name}>{name}</option>)}
              </select>
            )}
            {manager && !loading && <select aria-label="New from template" value=""
              className="h-10 rounded-lg border border-white/10 bg-[#14161B] px-3 text-sm text-zinc-100"
              onChange={e => applyTemplate(e.target.value)}>
              <option value="" disabled>New from template</option>
              {Object.keys(TEMPLATES).map(key => <option key={key}>{key}</option>)}
            </select>}
          </div>
        </header>
        {error && <p role="alert" className="text-sm text-red-300">{error} <button onClick={reload} className="underline">Retry</button></p>}
        {!data && loading && <LoadingRows label="Finding documentation"/>}
        {data && <DocumentBrowser repo={repo} files={data.files} filePath={loading ? '' : filePath}
          incomplete={data.incomplete} confirmLeave={confirmLeave} reload={() => { if (confirmLeave()) reload(); }}
          actions={!loading && filePath && <>
            <button className="doc-tool" onClick={exportMarkdown} aria-label="Export Markdown" title="Export Markdown"><Download size={16}/></button>
            {editable && <>
              <Button variant="secondary" size="sm" onClick={saveDraft} disabled={saving || publishing}>
                <Save size={14} /> {saving ? 'Saving…' : 'Save draft'}
              </Button>
              {data.writeCapable && <Button variant="primary" size="sm" onClick={publishPr} disabled={saving || publishing}>
                <GitPullRequest size={14} /> {publishing ? 'Opening PR…' : 'Publish PR'}
              </Button>}
            </>}
          </>}>
          {loading ? <LoadingRows label="Opening document"/> : data.fileError && !template && !data.draft ?
            <p role="alert" className="text-sm text-zinc-300">{data.fileError} <button className="text-[#C8F65D]" onClick={reload}>Retry</button></p> :
            !editable ? <div className="doc-reading"><MarkdownViewer content={content} base={base} filePath={filePath}/></div> :
            <div className="min-w-0">
                <Card className="overflow-hidden">
                  <CardHeader className="flex-wrap gap-2 py-3">
                    <div className="flex items-center gap-2">
                      {!template && data?.draft && <Badge tone="warning">{data.draft.status}</Badge>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        ['viewer', 'MD Viewer'],
                        ['split', 'Split'],
                        ['markdown', 'Markdown'],
                        ['richtext', 'Rich Text'],
                        ['diff', 'Git Diff'],
                      ].map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={mode === id} onClick={() => setMode(id)}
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
                    {mode === 'viewer' && (
                      <div className="doc-reading px-4">
                        <MarkdownViewer content={content} base={base} filePath={filePath} />
                      </div>
                    )}
                    {mode === 'split' && (
                      <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-2 md:divide-x md:divide-y-0">
                        <textarea
                          aria-label="Markdown source"
                          className="min-h-[460px] w-full resize-none bg-[#0C0D10] p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:outline-none"
                          value={content}
                          onChange={e => setContent(e.target.value)}
                        />
                        <div className="max-h-[460px] overflow-y-auto bg-[#14161B] p-4">
                          <MarkdownViewer content={content} base={base} filePath={filePath} />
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

                <details className="mt-4"><summary className="mb-2 cursor-pointer text-xs text-zinc-400">Publishing details and history</summary>
                <Card className="h-fit">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-zinc-400">
                      <ShieldCheck size={14} className="text-[#C8F65D]" /> Governance
                    </CardTitle>
                    {data?.liveUrl && (
                      <a aria-label="View file on GitHub" href={data.liveUrl} target="_blank" rel="noreferrer" className="text-xs text-[#C8F65D] hover:underline">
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
                </details>
            </div>}
        </DocumentBrowser>}
      </main>
    </AppShell>
  );
}
