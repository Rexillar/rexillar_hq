'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  HelpCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  compareReviews,
  evaluatePolicyReview,
  type CaseStatus,
  type PolicyCaseResult,
} from '@/lib/sentinel';
import { CANONICAL_SCENARIO } from '@/lib/sentinel-scenarios';

type PresetKey = 'proposed' | 'revert' | 'targeted';

function StatusBadge({ status }: { status: CaseStatus }) {
  if (status === 'Preserved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Preserved
      </span>
    );
  }
  if (status === 'Intended change') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Intended change
      </span>
    );
  }
  if (status === 'Clarification (Pass)') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-200">
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Clarification (Pass)
      </span>
    );
  }
  if (status === 'Regression') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Regression
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      Needs review
    </span>
  );
}

export default function SentinelWorkspace() {
  const [activePreset, setActivePreset] = useState<PresetKey>('proposed');
  const [candidateText, setCandidateText] = useState<string>(
    CANONICAL_SCENARIO.proposedPolicy.text,
  );
  const [intentConfirmed, setIntentConfirmed] = useState<boolean>(true);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('A');
  const [reviewerReason, setReviewerReason] = useState<string>('');

  const baselineReview = useMemo(
    () =>
      evaluatePolicyReview({
        previousText: CANONICAL_SCENARIO.previousPolicy.text,
        candidateText: CANONICAL_SCENARIO.proposedPolicy.text,
        cases: CANONICAL_SCENARIO.cases,
        cutoverDate: CANONICAL_SCENARIO.cutoverDate,
        intentConfirmed: true,
      }),
    [],
  );

  const review = useMemo(
    () =>
      evaluatePolicyReview({
        previousText: CANONICAL_SCENARIO.previousPolicy.text,
        candidateText,
        cases: CANONICAL_SCENARIO.cases,
        cutoverDate: CANONICAL_SCENARIO.cutoverDate,
        intentConfirmed,
      }),
    [candidateText, intentConfirmed],
  );

  const diff = useMemo(
    () => compareReviews(baselineReview, review),
    [baselineReview, review],
  );

  const activeResult: PolicyCaseResult | undefined = useMemo(
    () => review.results.find(r => r.caseId === selectedCaseId) ?? review.results[0],
    [review, selectedCaseId],
  );

  const selectPreset = (preset: PresetKey) => {
    setActivePreset(preset);
    if (preset === 'proposed') setCandidateText(CANONICAL_SCENARIO.proposedPolicy.text);
    else if (preset === 'revert') setCandidateText(CANONICAL_SCENARIO.broadRevertPolicy.text);
    else setCandidateText(CANONICAL_SCENARIO.targetedFixPolicy.text);
  };

  const handleExport = () => {
    const payload = {
      product: 'Sentinel by Rexillar',
      scenarioId: CANONICAL_SCENARIO.id,
      reviewerReason,
      comparisonToProposed: diff,
      review,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-${activePreset}-review.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="rounded-md bg-sky-500/20 px-2.5 py-1 text-sm font-bold tracking-tight text-sky-300">
              Sentinel
            </span>
            <span className="text-sm text-slate-400">
              by Rexillar · Pre-merge policy regression review
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              HQ Home
            </Link>
            <Link
              href="/recallgate"
              className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              RecallGate Retrieval
            </Link>
            <Link
              href="/hq/home"
              className="rounded-md bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Workspace
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Step 1 & 2: Proposed Change & Policy Intent */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                1. Proposed Policy Pull Request
              </p>
              <h1 className="mt-1 text-xl font-semibold text-white">
                {CANONICAL_SCENARIO.title}
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Two customers ask on day 20. <strong>Customer A</strong> bought 31 Dec 2026;{' '}
                <strong>Customer B</strong> bought 1 Jan 2027. Should they receive the same answer?
              </p>
            </div>
            <div
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                review.recommendation === 'Approve'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : review.recommendation === 'Request changes'
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              Recommendation: {review.recommendation}
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <label className="inline-flex items-center gap-2 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={intentConfirmed}
                onChange={e => setIntentConfirmed(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950"
              />
              <span>
                <strong>2. Policy owner confirms approved expectations</strong> (A=Eligible,
                B=Ineligible, C=Eligible, D=Ask for purchase date, E=Eligible, F=Ineligible)
              </span>
            </label>
          </div>
        </section>

        {/* Step 4: Try a Correction vs Broad Revert */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                3. Compare Candidate Wording: Broad Revert vs. Targeted Correction
              </h2>
              <p className="text-xs text-slate-400">
                Both repair choices are evaluated against the exact same cases, facts, and approved intent.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => selectPreset('proposed')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  activePreset === 'proposed'
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Proposed PR (2 defects)
              </button>
              <button
                type="button"
                onClick={() => selectPreset('revert')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  activePreset === 'revert'
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Broad Revert (30 days for all)
              </button>
              <button
                type="button"
                onClick={() => selectPreset('targeted')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  activePreset === 'targeted'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Targeted Correction
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="sentinel-prev-policy"
                className="block text-xs font-medium text-slate-400"
              >
                Previous Policy (baseline)
              </label>
              <textarea
                id="sentinel-prev-policy"
                readOnly
                rows={7}
                value={CANONICAL_SCENARIO.previousPolicy.text}
                className="mt-1 w-full rounded-md border border-slate-800 bg-slate-950 p-2.5 font-mono text-xs text-slate-300"
              />
            </div>
            <div>
              <label
                htmlFor="sentinel-cand-policy"
                className="block text-xs font-medium text-slate-400"
              >
                Candidate Policy Wording (editable)
              </label>
              <textarea
                id="sentinel-cand-policy"
                rows={7}
                value={candidateText}
                onChange={e => setCandidateText(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              />
            </div>
          </div>

          <div className="mt-3 rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-300">
            <strong>Compared to initial proposed PR:</strong> Repaired [
            {diff.repaired.join(', ') || 'none'}] · Broken [{diff.broken.join(', ') || 'none'}] ·
            Still unresolved [{diff.stillUnresolved.join(', ') || 'none'}]
          </div>
        </section>

        {/* Step 3: Case-by-case Customer Impact Table & Cited Clauses */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-base font-semibold text-white">
            4. Customer Impact & Evidence Table
          </h2>
          <p className="text-xs text-slate-400">
            Select any row to inspect the supporting or conflicting clause, or missing evidence.
          </p>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2 pr-3">Case</th>
                  <th className="py-2 pr-3">Customer Facts</th>
                  <th className="py-2 pr-3">Previous</th>
                  <th className="py-2 pr-3">Approved</th>
                  <th className="py-2 pr-3">Candidate</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {review.results.map(r => (
                  <tr
                    key={r.caseId}
                    onClick={() => setSelectedCaseId(r.caseId)}
                    className={`cursor-pointer border-b border-slate-800/70 transition-colors hover:bg-slate-800/40 ${
                      selectedCaseId === r.caseId ? 'bg-sky-500/10' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-medium text-white">{r.label}</td>
                    <td className="py-2.5 pr-3 text-xs text-slate-300">{r.facts}</td>
                    <td className="py-2.5 pr-3 text-xs text-slate-400">{r.previousExpected}</td>
                    <td className="py-2.5 pr-3 text-xs text-slate-200">{r.approvedCandidate}</td>
                    <td className="py-2.5 pr-3 text-xs font-semibold text-white">
                      {r.candidateOutcome}
                    </td>
                    <td className="py-2.5">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeResult && (
            <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-white">{activeResult.label}</strong>
                <StatusBadge status={activeResult.status} />
              </div>
              <p className="mt-1.5 text-sm text-slate-200">{activeResult.explanation}</p>
              <p className="mt-2 text-xs text-slate-400">
                {activeResult.clause
                  ? `Cited clause (${activeResult.clause.heading}, line ${activeResult.clause.line}): "${activeResult.clause.text}"`
                  : `Missing evidence: ${activeResult.missingEvidence ?? 'No matching clause found.'}`}
              </p>
            </div>
          )}
        </section>

        {/* Step 5: Reviewer Decision Notes */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <label
            htmlFor="sentinel-reviewer-reason"
            className="block text-sm font-semibold text-white"
          >
            5. Retained Reviewer Reason
          </label>
          <input
            id="sentinel-reviewer-reason"
            type="text"
            value={reviewerReason}
            onChange={e => setReviewerReason(e.target.value)}
            placeholder="e.g., Restored 30-day pre-cutover promise and exchange exception while keeping 14-day rule for 2027+ purchases."
            className="mt-2 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          />
        </section>
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-400">
        Built by{' '}
        <a
          href="https://github.com/jadeja-mohitrajsinh"
          target="_blank"
          rel="noreferrer"
          className="text-sky-400 hover:underline"
        >
          Mohitrajsinh Jadeja
        </a>{' '}
        · An open-source project from{' '}
        <a
          href="https://github.com/Rexillar"
          target="_blank"
          rel="noreferrer"
          className="text-sky-400 hover:underline"
        >
          Rexillar
        </a>{' '}
        · Evidence boundary: evaluates documented policy clauses, not live customer traffic.
      </footer>
    </div>
  );
}
