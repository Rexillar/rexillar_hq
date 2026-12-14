'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  GitCommit,
  Play,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  isPrReviewStale,
  runPrPolicyReview,
  type PrPolicyReviewRecord,
} from '@/lib/sentinel-pr';
import { CANONICAL_SCENARIO } from '@/lib/sentinel-scenarios';

interface PrInfo {
  repository: string;
  number: number;
  title: string;
  baseCommit?: string;
  latestCommit?: string;
}

interface ChangedFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
}

interface PrPolicyReviewPanelProps {
  pr: PrInfo;
  existingRecord?: PrPolicyReviewRecord | null;
  onSaveRecord: (record: PrPolicyReviewRecord) => void;
  onClose: () => void;
}

export default function PrPolicyReviewPanel({
  pr,
  existingRecord,
  onSaveRecord,
  onClose,
}: PrPolicyReviewPanelProps) {
  const [baseCommit, setBaseCommit] = useState<string>(pr.baseCommit || '');
  const [latestCommit, setLatestCommit] = useState<string>(pr.latestCommit || '');
  const [changedFiles, setChangedFiles] = useState<ChangedFile[]>([]);
  const [policyDocPath, setPolicyDocPath] = useState<string>(
    existingRecord?.policyDocPath || '',
  );
  const [previousText, setPreviousText] = useState<string>('');
  const [candidateText, setCandidateText] = useState<string>('');
  const [inputSource, setInputSource] = useState<'github' | 'demo' | 'empty'>('empty');
  const [loadingPr, setLoadingPr] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string>('');

  const [caseRevision, setCaseRevision] = useState<string>(
    existingRecord?.caseRevision || CANONICAL_SCENARIO.id,
  );
  const [revisionNote, setRevisionNote] = useState<string>('');
  const [intentConfirmed, setIntentConfirmed] = useState<boolean>(true);
  const [record, setRecord] = useState<PrPolicyReviewRecord | null>(existingRecord ?? null);
  const [draftComment, setDraftComment] = useState<string>(
    existingRecord?.draftComment || '',
  );
  const [confirmDraft, setConfirmDraft] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const loadFromGitHub = useCallback(
    async (overridePath?: string) => {
      setLoadingPr(true);
      setFetchError('');
      try {
        const query = new URLSearchParams({
          repo: pr.repository,
          pr: String(pr.number),
        });
        if (overridePath) query.set('path', overridePath);
        const res = await fetch(`/api/hq/sentinel/pr-files?${query}`, {
          credentials: 'include',
        });
        const body = await res.json();
        if (!res.ok || !body.success) {
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        const data = body.data;
        setBaseCommit(data.baseCommit || '');
        setLatestCommit(data.latestCommit || '');
        setChangedFiles(Array.isArray(data.changedFiles) ? data.changedFiles : []);
        setPolicyDocPath(data.policyDocPath || '');
        setPreviousText(data.previousText ?? '');
        setCandidateText(data.candidateText ?? '');
        setInputSource('github');
      } catch (err) {
        setFetchError(
          err instanceof Error ? err.message : 'Unable to fetch PR files from GitHub.',
        );
      } finally {
        setLoadingPr(false);
      }
    },
    [pr.repository, pr.number],
  );

  useEffect(() => {
    loadFromGitHub(existingRecord?.policyDocPath || undefined);
  }, [loadFromGitHub, existingRecord?.policyDocPath]);

  const loadDemoScenario = () => {
    setFetchError('');
    setPolicyDocPath('docs/return-policy.md');
    setPreviousText(CANONICAL_SCENARIO.previousPolicy.text);
    setCandidateText(CANONICAL_SCENARIO.proposedPolicy.text);
    setInputSource('demo');
  };

  const stale = record && latestCommit ? isPrReviewStale(record, latestCommit) : false;

  const handleRun = () => {
    const next = runPrPolicyReview({
      repository: pr.repository,
      prNumber: pr.number,
      prTitle: pr.title,
      baseCommit: baseCommit || 'unrecorded-base',
      latestCommit: latestCommit || 'unrecorded-head',
      policyDocPath: policyDocPath || 'unknown-doc',
      previousText,
      candidateText,
      caseRevision,
      intentConfirmed,
    });
    setRecord(next);
    setDraftComment(next.draftComment);
    setConfirmDraft(false);
    setCopied(false);
    onSaveRecord(next);
  };

  const handleConfirmNewRevision = () => {
    if (!revisionNote.trim()) return;
    const nextRev = `${CANONICAL_SCENARIO.id}-${Date.now().toString(36)}`;
    setCaseRevision(nextRev);
    setIntentConfirmed(true);
  };

  const handleCopyDraft = async () => {
    if (!confirmDraft || !draftComment) return;
    try {
      await navigator.clipboard.writeText(draftComment);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      aria-label="Policy Review panel"
      className="space-y-4 rounded-xl border border-[#C8F65D]/30 bg-[#14161B] p-5 text-zinc-100"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C8F65D]">
            Sentinel Policy Review · Advisory
          </p>
          <h2 className="mt-1 text-base font-semibold text-white">
            #{pr.number} · {pr.title}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs text-zinc-400">
            <GitCommit size={12} />
            <span>
              {pr.repository} · base {baseCommit ? baseCommit.slice(0, 7) : 'pending'} → latest{' '}
              {latestCommit ? latestCommit.slice(0, 7) : 'pending'} · suite {caseRevision}
            </span>
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-300">
              {inputSource === 'github'
                ? 'Source: GitHub PR commits'
                : inputSource === 'demo'
                  ? 'Source: Built-in demo scenario'
                  : 'Source: Not loaded'}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadFromGitHub(policyDocPath || undefined)}
            disabled={loadingPr}
            className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/[0.05]"
          >
            <RefreshCw size={12} className={loadingPr ? 'animate-spin' : ''} />
            {loadingPr ? 'Loading PR…' : 'Reload PR commits'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy review panel"
            className="rounded-md border border-white/[0.1] p-1.5 text-zinc-400 hover:bg-white/[0.05] hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <span>GitHub PR read unavailable ({fetchError}).</span>
          <button
            type="button"
            onClick={loadDemoScenario}
            className="rounded border border-amber-400/40 px-2.5 py-1 font-medium text-amber-100 hover:bg-amber-500/20"
          >
            Load built-in demo scenario
          </button>
        </div>
      )}

      {stale && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle size={14} />
            PR commit changed ({record?.latestCommit.slice(0, 7)} → {latestCommit.slice(0, 7)}).
            Saved review is stale.
          </span>
          <button
            type="button"
            onClick={handleRun}
            className="inline-flex items-center gap-1 rounded bg-amber-400 px-2.5 py-1 font-semibold text-zinc-950 hover:bg-amber-300"
          >
            <RefreshCw size={12} /> Rerun on latest commit
          </button>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="block text-xs text-zinc-400">
            Policy document in PR
            {changedFiles.length > 0 ? (
              <select
                value={policyDocPath}
                onChange={e => loadFromGitHub(e.target.value)}
                className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0C0D10] px-3 py-1.5 font-mono text-xs text-zinc-100"
              >
                {changedFiles.map(f => (
                  <option key={f.filename} value={f.filename}>
                    {f.filename} ({f.status}, +{f.additions}/-{f.deletions})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={policyDocPath}
                onChange={e => setPolicyDocPath(e.target.value)}
                placeholder="docs/return-policy.md"
                className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0C0D10] px-3 py-1.5 font-mono text-xs text-zinc-100"
              />
            )}
          </label>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="inline-flex items-center gap-2 pb-1.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={intentConfirmed}
              onChange={e => setIntentConfirmed(e.target.checked)}
              className="rounded border-white/20 bg-[#0C0D10]"
            />
            Policy owner confirmed approved expectations ({caseRevision})
          </label>
          <button
            type="button"
            onClick={handleRun}
            disabled={!candidateText.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C8F65D] px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-40"
          >
            <Play size={13} /> Run policy review
          </button>
        </div>
      </div>

      {/* Reviewer authority: explicit case revision */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-[#0C0D10] px-3 py-2 text-xs">
        <span className="text-zinc-400">
          Changing PR wording never alters approved expectations. To record an intentional expectation change:
        </span>
        <input
          type="text"
          value={revisionNote}
          onChange={e => setRevisionNote(e.target.value)}
          placeholder="Policy owner reason for new case revision..."
          className="min-w-[220px] flex-1 rounded border border-white/[0.1] bg-[#14161B] px-2.5 py-1 text-xs text-zinc-100"
        />
        <button
          type="button"
          onClick={handleConfirmNewRevision}
          disabled={!revisionNote.trim()}
          className="rounded border border-white/[0.15] px-2.5 py-1 text-xs font-medium text-zinc-200 disabled:opacity-40"
        >
          Record case revision
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="block text-xs text-zinc-400">
            Base commit policy wording ({baseCommit ? baseCommit.slice(0, 7) : 'base'})
            <textarea
              rows={5}
              value={previousText}
              onChange={e => setPreviousText(e.target.value)}
              className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0C0D10] p-2 font-mono text-[11px] text-zinc-200"
            />
          </label>
        </div>
        <div>
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Head commit policy wording ({latestCommit ? latestCommit.slice(0, 7) : 'head'})</span>
            <button
              type="button"
              onClick={() => setCandidateText(CANONICAL_SCENARIO.targetedFixPolicy.text)}
              className="text-[#C8F65D] hover:underline"
            >
              Test targeted fix locally
            </button>
          </div>
          <textarea
            aria-label="PR candidate policy wording"
            rows={5}
            value={candidateText}
            onChange={e => setCandidateText(e.target.value)}
            className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0C0D10] p-2 font-mono text-[11px] text-zinc-100"
          />
        </div>
      </div>

      {record && (
        <div className="space-y-3 border-t border-white/[0.08] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold">
              <ShieldAlert size={15} className="text-[#C8F65D]" />
              <span>Advisory Result: {record.review.recommendation}</span>
            </div>
            <span className="font-mono text-[11px] text-zinc-400">
              Regressions: {record.review.counts.regressions} · Needs review:{' '}
              {record.review.counts.needsReview} · Intended changes:{' '}
              {record.review.counts.intendedChanges} · Preserved: {record.review.counts.preserved}
            </span>
          </div>

          <div className="space-y-1.5">
            {record.review.results.map(item => (
              <div
                key={item.caseId}
                className="rounded-md border border-white/[0.06] bg-[#0C0D10] px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-zinc-100">{item.label}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      item.status === 'Regression'
                        ? 'bg-red-500/20 text-red-300'
                        : item.status === 'Needs review'
                          ? 'bg-amber-500/20 text-amber-300'
                          : item.status === 'Intended change'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-1 text-zinc-400">{item.explanation}</p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500">
                  {item.clause
                    ? `Clause (${item.clause.heading}, line ${item.clause.line}): "${item.clause.text}"`
                    : `Missing evidence: ${item.missingEvidence ?? 'No matching clause'}`}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-white/[0.08] bg-[#0C0D10] p-3">
            <label className="block text-xs font-medium text-zinc-300">
              Draft correction / GitHub review comment (requires confirmation before posting)
              <textarea
                rows={4}
                value={draftComment}
                onChange={e => setDraftComment(e.target.value)}
                className="mt-1.5 w-full rounded border border-white/[0.1] bg-[#14161B] p-2 font-mono text-[11px] text-zinc-200"
              />
            </label>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={confirmDraft}
                  onChange={e => setConfirmDraft(e.target.checked)}
                />
                Confirm comment wording before copying/posting to GitHub
              </label>
              <button
                type="button"
                disabled={!confirmDraft}
                onClick={handleCopyDraft}
                className="inline-flex items-center gap-1.5 rounded border border-white/[0.12] px-2.5 py-1 text-xs font-medium text-zinc-200 disabled:opacity-40"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? 'Copied draft' : 'Copy confirmed draft'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
