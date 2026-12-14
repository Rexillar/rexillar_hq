'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Play, RefreshCw, ShieldAlert, X } from 'lucide-react';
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
  const baseCommit = pr.baseCommit || 'base-sha';
  const latestCommit = pr.latestCommit || 'head-sha';

  const [policyDocPath, setPolicyDocPath] = useState<string>(
    existingRecord?.policyDocPath || 'docs/return-policy.md',
  );
  const [previousText, setPreviousText] = useState<string>(
    CANONICAL_SCENARIO.previousPolicy.text,
  );
  const [candidateText, setCandidateText] = useState<string>(
    CANONICAL_SCENARIO.proposedPolicy.text,
  );
  const [caseRevision] = useState<string>(
    existingRecord?.caseRevision || CANONICAL_SCENARIO.id,
  );
  const [intentConfirmed, setIntentConfirmed] = useState<boolean>(true);
  const [record, setRecord] = useState<PrPolicyReviewRecord | null>(existingRecord ?? null);
  const [draftComment, setDraftComment] = useState<string>(
    existingRecord?.draftComment || '',
  );
  const [confirmDraft, setConfirmDraft] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const stale = record ? isPrReviewStale(record, latestCommit) : false;

  const handleRun = () => {
    const next = runPrPolicyReview({
      repository: pr.repository,
      prNumber: pr.number,
      prTitle: pr.title,
      baseCommit,
      latestCommit,
      policyDocPath,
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
          <p className="mt-0.5 font-mono text-xs text-zinc-400">
            {pr.repository} · base {baseCommit.slice(0, 7)} → latest {latestCommit.slice(0, 7)} · suite{' '}
            {caseRevision}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close policy review panel"
          className="rounded-md border border-white/[0.1] p-1.5 text-zinc-400 hover:bg-white/[0.05] hover:text-white"
        >
          <X size={16} />
        </button>
      </div>

      {stale && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle size={14} />
            PR commit changed ({record?.latestCommit.slice(0, 7)} → {latestCommit.slice(0, 7)}). Saved review is stale.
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
        <label className="block text-xs text-zinc-400">
          Policy document path
          <input
            type="text"
            value={policyDocPath}
            onChange={e => setPolicyDocPath(e.target.value)}
            className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0C0D10] px-3 py-1.5 font-mono text-xs text-zinc-100"
          />
        </label>
        <div className="flex items-end justify-between gap-2">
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
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C8F65D] px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:opacity-90"
          >
            <Play size={13} /> Run policy review
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="block text-xs text-zinc-400">
            Base commit policy wording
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
            <span>PR candidate policy wording</span>
            <button
              type="button"
              onClick={() => setCandidateText(CANONICAL_SCENARIO.targetedFixPolicy.text)}
              className="text-[#C8F65D] hover:underline"
            >
              Load targeted fix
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
              <span>
                Advisory Result: {record.review.recommendation}
              </span>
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
                    : `Missing evidence: ${item.missingEvidence ?? 'None'}`}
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
