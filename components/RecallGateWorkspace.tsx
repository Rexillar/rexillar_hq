'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  FlaskConical,
  HelpCircle,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  STRATEGIES,
  STRATEGY_LABELS,
  ValidationError,
  chunkDocument,
  compareReports,
  evaluateSuite,
  parseSuite,
  reevaluateReport,
  retrieveForCase,
  validateReportBundle,
  type CaseResult,
  type ComparisonResult,
  type Report,
  type Strategy,
  type TestCase,
} from '@/lib/recallgate';
import { PYTHON_BENCHMARK_PRESET, RETRY_POLICY_SAMPLE, type RecallGatePreset } from '@/lib/recallgate-samples';

type Mode = 'benchmark' | 'custom';

function VerdictBadge({ verdict }: { verdict: 'PASS' | 'HOLD' | 'UNKNOWN' }) {
  if (verdict === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        PASS
      </span>
    );
  }
  if (verdict === 'HOLD') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        HOLD
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      UNKNOWN
    </span>
  );
}

export default function RecallGateWorkspace() {
  const [mode, setMode] = useState<Mode>('benchmark');
  const [activePresetId, setActivePresetId] = useState<string>(PYTHON_BENCHMARK_PRESET.id);

  const [baseVersion, setBaseVersion] = useState<string>(PYTHON_BENCHMARK_PRESET.baselineVersion);
  const [candVersion, setCandVersion] = useState<string>(PYTHON_BENCHMARK_PRESET.candidateVersion);
  const [baseDoc, setBaseDoc] = useState<string>(PYTHON_BENCHMARK_PRESET.baselineText);
  const [candDoc, setCandDoc] = useState<string>(PYTHON_BENCHMARK_PRESET.candidateText);
  const [suiteJson, setSuiteJson] = useState<string>(
    JSON.stringify(PYTHON_BENCHMARK_PRESET.cases, null, 2),
  );

  const [baselineStrategy, setBaselineStrategy] = useState<Strategy>('mixed');
  const [candidateStrategy, setCandidateStrategy] = useState<Strategy>('route_version');
  const [topK, setTopK] = useState<number>(3);
  const [allowTunedPreset, setAllowTunedPreset] = useState<boolean>(false);

  const [baselineReport, setBaselineReport] = useState<Report | null>(null);
  const [candidateReport, setCandidateReport] = useState<Report | null>(null);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('pool-312');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reEvalWarnings, setReEvalWarnings] = useState<string[]>([]);
  const [importedNotice, setImportedNotice] = useState<string | null>(null);

  const STORAGE_KEY = 'recallgate_workspace_draft_v1';

  const [supportedVersionsInput, setSupportedVersionsInput] = useState<string>(
    `${PYTHON_BENCHMARK_PRESET.baselineVersion}, ${PYTHON_BENCHMARK_PRESET.candidateVersion}`,
  );
  const [aliasesInput, setAliasesInput] = useState<string>('');

  // Interactive Add Case form
  const [newCaseId, setNewCaseId] = useState<string>('');
  const [newCaseQuestion, setNewCaseQuestion] = useState<string>('');
  const [newCaseTarget, setNewCaseTarget] = useState<string>(PYTHON_BENCHMARK_PRESET.baselineVersion);
  const [newCaseRequired, setNewCaseRequired] = useState<string>('');
  const [newCaseForbidden, setNewCaseForbidden] = useState<string>(PYTHON_BENCHMARK_PRESET.candidateVersion);

  // Custom probe wording (excluded from approved suite)
  const [probeText, setProbeText] = useState<string>('');
  const [probeTargetVersion, setProbeTargetVersion] = useState<string>('3.12');
  const [probeResults, setProbeResults] = useState<ReturnType<typeof retrieveForCase> | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed.baseVersion) setBaseVersion(parsed.baseVersion);
      if (parsed.candVersion) setCandVersion(parsed.candVersion);
      if (parsed.baseDoc) setBaseDoc(parsed.baseDoc);
      if (parsed.candDoc) setCandDoc(parsed.candDoc);
      if (parsed.suiteJson) setSuiteJson(parsed.suiteJson);
      if (parsed.supportedVersionsInput) setSupportedVersionsInput(parsed.supportedVersionsInput);
    } catch {
      // Ignore corrupted local draft
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          baseVersion,
          candVersion,
          baseDoc,
          candDoc,
          suiteJson,
          supportedVersionsInput,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [baseVersion, candVersion, baseDoc, candDoc, suiteJson, supportedVersionsInput]);

  const loadPreset = (preset: RecallGatePreset) => {
    setMode('benchmark');
    setActivePresetId(preset.id);
    setBaseVersion(preset.baselineVersion);
    setCandVersion(preset.candidateVersion);
    setBaseDoc(preset.baselineText);
    setCandDoc(preset.candidateText);
    setSuiteJson(JSON.stringify(preset.cases, null, 2));
    setSupportedVersionsInput(`${preset.baselineVersion}, ${preset.candidateVersion}`);
    setSelectedCaseId(preset.cases[0]?.id ?? '');
    setProbeTargetVersion(preset.baselineVersion);
    setProbeText(preset.cases[0]?.question ?? '');
    setProbeResults(null);
    setErrorMsg(null);
    setReEvalWarnings([]);
    setImportedNotice(null);
  };

  const executeComparison = (
    overrideBaseStrategy?: Strategy,
    overrideCandStrategy?: Strategy,
  ) => {
    setErrorMsg(null);
    setReEvalWarnings([]);
    setImportedNotice(null);

    const bStrat = overrideBaseStrategy ?? baselineStrategy;
    const cStrat = overrideCandStrategy ?? candidateStrategy;
    if (overrideBaseStrategy) setBaselineStrategy(overrideBaseStrategy);
    if (overrideCandStrategy) setCandidateStrategy(overrideCandStrategy);

    try {
      if (baseVersion.trim() === candVersion.trim()) {
        throw new ValidationError(null, 'version', 'baseline and candidate release labels must be distinct');
      }
      const parsedRaw = JSON.parse(suiteJson);
      const cases = parseSuite(parsedRaw);
      const passages = [
        ...chunkDocument(baseVersion.trim(), baseDoc, `${baseVersion.trim()}.md`),
        ...chunkDocument(candVersion.trim(), candDoc, `${candVersion.trim()}.md`),
      ];

      const expansionTerms =
        mode === 'benchmark' && activePresetId === PYTHON_BENCHMARK_PRESET.id
          ? PYTHON_BENCHMARK_PRESET.expansionTerms
          : undefined;

      const supportedVersions = supportedVersionsInput
        .split(',')
        .map(v => v.trim())
        .filter(Boolean);
      const versionAliases: Record<string, string> = {};
      for (const pair of aliasesInput.split(',')) {
        const [alias, target] = pair.split('=').map(s => s?.trim());
        if (alias && target) versionAliases[alias] = target;
      }

      const bReport = evaluateSuite(cases, passages, {
        strategy: bStrat,
        topK,
        allowTunedPreset,
        expansionTerms,
        supportedVersions: supportedVersions.length > 0 ? supportedVersions : undefined,
        versionAliases,
      });
      const cReport = evaluateSuite(cases, passages, {
        strategy: cStrat,
        topK,
        allowTunedPreset,
        expansionTerms,
        supportedVersions: supportedVersions.length > 0 ? supportedVersions : undefined,
        versionAliases,
      });

      setBaselineReport(bReport);
      setCandidateReport(cReport);
      setComparison(compareReports(bReport, cReport));
      if (cases.length > 0 && !cases.some(c => c.id === selectedCaseId)) {
        setSelectedCaseId(cases[0].id);
      }
    } catch (err) {
      setBaselineReport(null);
      setCandidateReport(null);
      setComparison(null);
      setErrorMsg(err instanceof Error ? err.message : 'Invalid input or configuration');
    }
  };

  const handleReset = () => {
    setBaselineReport(null);
    setCandidateReport(null);
    setComparison(null);
    setErrorMsg(null);
    setReEvalWarnings([]);
    setImportedNotice(null);
    setProbeResults(null);
  };

  const handleClearLocalData = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    loadPreset(PYTHON_BENCHMARK_PRESET);
    handleReset();
    setImportedNotice('Cleared local draft data and restored default Python benchmark.');
  };

  const handleAddCase = () => {
    setErrorMsg(null);
    try {
      const existing = JSON.parse(suiteJson);
      const list = Array.isArray(existing) ? existing : [];
      const nextCase = {
        id: newCaseId.trim(),
        question: newCaseQuestion.trim(),
        targetVersion: newCaseTarget.trim(),
        requiredText: newCaseRequired,
        forbiddenVersions: newCaseForbidden
          .split(',')
          .map(v => v.trim())
          .filter(Boolean),
      };
      const updated = [...list, nextCase];
      parseSuite(updated);
      setSuiteJson(JSON.stringify(updated, null, 2));
      setNewCaseId('');
      setNewCaseQuestion('');
      setNewCaseRequired('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add case');
    }
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    target: 'base' | 'cand' | 'suite',
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (target === 'base') setBaseDoc(text);
    else if (target === 'cand') setCandDoc(text);
    else setSuiteJson(text);
  };

  const handleDownloadReport = () => {
    if (!candidateReport) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      baseline: baselineReport,
      candidate: candidateReport,
      comparison,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recallgate-${candidateReport.strategy}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportReport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setReEvalWarnings([]);
    try {
      const parsed = JSON.parse(await file.text());
      const savedCandidate: Report = validateReportBundle(parsed.candidate ?? parsed);
      const savedBaseline: Report | null = parsed.baseline
        ? validateReportBundle(parsed.baseline)
        : null;
      const currentCases = parseSuite(JSON.parse(suiteJson));
      const { report: recomputedCand, warnings } = reevaluateReport(savedCandidate, currentCases);
      setCandidateReport(recomputedCand);
      if (savedBaseline) {
        const { report: recomputedBase, warnings: baseWarnings } = reevaluateReport(
          savedBaseline,
          currentCases,
        );
        setBaselineReport(recomputedBase);
        setComparison(compareReports(recomputedBase, recomputedCand));
        setReEvalWarnings([...baseWarnings, ...warnings]);
      } else {
        setBaselineReport(null);
        setComparison(null);
        setReEvalWarnings(warnings);
      }
      setImportedNotice(`Re-evaluated imported report '${file.name}' against current suite.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import and re-evaluate report');
    }
  };

  const handleRunProbe = () => {
    setErrorMsg(null);
    try {
      const passages = [
        ...chunkDocument(baseVersion.trim(), baseDoc, `${baseVersion.trim()}.md`),
        ...chunkDocument(candVersion.trim(), candDoc, `${candVersion.trim()}.md`),
      ];
      const probeCase: TestCase = {
        id: 'custom-probe',
        question: probeText || 'What determines max_workers?',
        targetVersion: probeTargetVersion,
        requiredText: 'probe',
        forbiddenVersions: [],
      };
      const ranked = retrieveForCase(passages, probeCase, {
        strategy: candidateStrategy,
        topK,
        allowTunedPreset,
      });
      setProbeResults(ranked);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Probe failed');
    }
  };

  const selectedBaseResult: CaseResult | undefined = useMemo(
    () => baselineReport?.results.find(r => r.caseId === selectedCaseId),
    [baselineReport, selectedCaseId],
  );
  const selectedCandResult: CaseResult | undefined = useMemo(
    () => candidateReport?.results.find(r => r.caseId === selectedCaseId),
    [candidateReport, selectedCaseId],
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="rounded-md bg-sky-500/20 px-2.5 py-1 text-sm font-bold tracking-tight text-sky-300">
              RecallGate
            </span>
            <span className="text-sm text-slate-400">
              Versioned documentation release check · REXILLAR HQ
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              HQ Home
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
        {/* Primary Mode Selector */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-white">
                Verify versioned documentation retrieval before release
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Compare baseline and candidate retrieval strategies on identical questions, inspect ranked source lines, and export reproducible verdicts offline.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => loadPreset(PYTHON_BENCHMARK_PRESET)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  mode === 'benchmark' && activePresetId === PYTHON_BENCHMARK_PRESET.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
                Try Python benchmark
              </button>
              <button
                type="button"
                onClick={() => loadPreset(RETRY_POLICY_SAMPLE)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  mode === 'benchmark' && activePresetId === RETRY_POLICY_SAMPLE.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Try API Retry corpus
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('custom');
                  handleReset();
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  mode === 'custom'
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Check my documents
              </button>
            </div>
          </div>
        </section>

        {/* Corpus & Suite Inputs */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="base-ver" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Baseline Release Label
              </label>
              <label className="cursor-pointer text-xs text-sky-400 hover:underline">
                Upload .md/.txt
                <input
                  type="file"
                  accept=".md,.txt,text/markdown,text/plain"
                  className="sr-only"
                  onChange={e => handleFileUpload(e, 'base')}
                />
              </label>
            </div>
            <input
              id="base-ver"
              value={baseVersion}
              onChange={e => setBaseVersion(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <label htmlFor="base-doc" className="sr-only">
              Baseline document content
            </label>
            <textarea
              id="base-doc"
              rows={8}
              value={baseDoc}
              onChange={e => setBaseDoc(e.target.value)}
              className="mt-2 w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="cand-ver" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Candidate Release Label
              </label>
              <label className="cursor-pointer text-xs text-sky-400 hover:underline">
                Upload .md/.txt
                <input
                  type="file"
                  accept=".md,.txt,text/markdown,text/plain"
                  className="sr-only"
                  onChange={e => handleFileUpload(e, 'cand')}
                />
              </label>
            </div>
            <input
              id="cand-ver"
              value={candVersion}
              onChange={e => setCandVersion(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <label htmlFor="cand-doc" className="sr-only">
              Candidate document content
            </label>
            <textarea
              id="cand-doc"
              rows={8}
              value={candDoc}
              onChange={e => setCandDoc(e.target.value)}
              className="mt-2 w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="suite-json" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Approved Suite (JSON, 1–100 cases)
              </label>
              <label className="cursor-pointer text-xs text-sky-400 hover:underline">
                Upload .json
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={e => handleFileUpload(e, 'suite')}
                />
              </label>
            </div>
            <textarea
              id="suite-json"
              rows={10}
              value={suiteJson}
              onChange={e => setSuiteJson(e.target.value)}
              className="mt-2 w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
          </div>
        </section>

        {/* Controls */}
        <section className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="baseline-strategy" className="block text-xs font-medium text-slate-400">
                Baseline strategy
              </label>
              <select
                id="baseline-strategy"
                value={baselineStrategy}
                onChange={e => setBaselineStrategy(e.target.value as Strategy)}
                className="mt-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {STRATEGIES.map(s => (
                  <option key={s} value={s}>
                    {STRATEGY_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="candidate-strategy" className="block text-xs font-medium text-slate-400">
                Candidate strategy
              </label>
              <select
                id="candidate-strategy"
                value={candidateStrategy}
                onChange={e => setCandidateStrategy(e.target.value as Strategy)}
                className="mt-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {STRATEGIES.map(s => (
                  <option key={s} value={s}>
                    {STRATEGY_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="top-k" className="block text-xs font-medium text-slate-400">
                Retrieval depth (top-k)
              </label>
              <input
                id="top-k"
                type="number"
                min={1}
                max={10}
                value={topK}
                onChange={e => setTopK(Number(e.target.value))}
                className="mt-1 w-24 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              />
            </div>

            <label className="inline-flex items-center gap-2 pb-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={allowTunedPreset}
                onChange={e => setAllowTunedPreset(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950"
              />
              Allow tuned preset (expanded)
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => executeComparison()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Run Release Check
            </button>
            <button
              type="button"
              onClick={() => executeComparison('newest', 'route_version')}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-sm font-medium text-sky-300 hover:bg-sky-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Repair experiment (Newest vs Route)
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
            <button
              type="button"
              onClick={handleClearLocalData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Clear local data
            </button>
          </div>
          <div className="mt-3 flex w-full flex-wrap gap-4 border-t border-slate-800 pt-3 text-xs">
            <label className="flex items-center gap-2 text-slate-400">
              <span>Supported versions:</span>
              <input
                aria-label="Confirmed supported versions"
                value={supportedVersionsInput}
                onChange={e => setSupportedVersionsInput(e.target.value)}
                placeholder="3.12, 3.13"
                className="w-44 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              />
            </label>
            <label className="flex items-center gap-2 text-slate-400">
              <span>Version aliases (optional):</span>
              <input
                aria-label="Version aliases"
                value={aliasesInput}
                onChange={e => setAliasesInput(e.target.value)}
                placeholder="py312=3.12, py313=3.13"
                className="w-52 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              />
            </label>
          </div>
        </section>

        {/* Interactive Add Case Builder */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Add Case to Suite
          </h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-6">
            <input
              aria-label="New case ID"
              value={newCaseId}
              onChange={e => setNewCaseId(e.target.value)}
              placeholder="case-id"
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <input
              aria-label="New case question"
              value={newCaseQuestion}
              onChange={e => setNewCaseQuestion(e.target.value)}
              placeholder="Question..."
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white sm:col-span-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <input
              aria-label="Target version"
              value={newCaseTarget}
              onChange={e => setNewCaseTarget(e.target.value)}
              placeholder="Target ver"
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <input
              aria-label="Required text"
              value={newCaseRequired}
              onChange={e => setNewCaseRequired(e.target.value)}
              placeholder="Required text"
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <div className="flex gap-1.5">
              <input
                aria-label="Forbidden versions"
                value={newCaseForbidden}
                onChange={e => setNewCaseForbidden(e.target.value)}
                placeholder="Forbidden (csv)"
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              />
              <button
                type="button"
                onClick={handleAddCase}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </div>
        </section>

        {/* Validation / Warnings */}
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <div>
              <strong>Blocked invalid input:</strong> {errorMsg}
            </div>
          </div>
        )}

        {importedNotice && (
          <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-sky-200">
            {importedNotice}
          </div>
        )}

        {reEvalWarnings.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200"
          >
            <strong>Saved verdict mismatch detected during observation re-evaluation:</strong>
            <ul className="mt-1 list-disc pl-5">
              {reEvalWarnings.map(w => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Release Summary & Export */}
        {candidateReport && (
          <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Release Summary</h2>
                <p className="text-xs text-slate-400">
                  Depth top-{candidateReport.topK} · Tokenizer {candidateReport.tokenizer} · Suite{' '}
                  <code>{candidateReport.suiteHash.slice(0, 12)}</code>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export JSON Evidence
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Reload & Re-evaluate JSON
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={handleImportReport}
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {baselineReport && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-300">
                      Baseline ({STRATEGY_LABELS[baselineReport.strategy]})
                    </span>
                    <VerdictBadge verdict={baselineReport.verdict} />
                  </div>
                  <p className="mt-2 text-sm text-slate-400">
                    Passed: {baselineReport.counts.pass}/{baselineReport.counts.total} · Hold:{' '}
                    {baselineReport.counts.hold} · Incomplete: {baselineReport.counts.incomplete}
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-300">
                    Candidate ({STRATEGY_LABELS[candidateReport.strategy]})
                  </span>
                  <VerdictBadge verdict={candidateReport.verdict} />
                </div>
                <p className="mt-2 text-sm text-slate-400">
                  Passed: {candidateReport.counts.pass}/{candidateReport.counts.total} · Hold:{' '}
                  {candidateReport.counts.hold} · Incomplete: {candidateReport.counts.incomplete}
                </p>
              </div>
            </div>

            {comparison && (
              <>
                {comparison.configChanges.length > 0 && (
                  <div className="rounded-md border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs text-slate-300">
                    <strong>Configuration changes:</strong> {comparison.configChanges.join(' · ')}
                  </div>
                )}
                <div className="grid gap-2 text-xs sm:grid-cols-5">
                <div className="rounded-md border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-400">Regressions</div>
                  <div className="mt-1 font-semibold text-rose-300">
                    {comparison.regressions.length > 0 ? comparison.regressions.join(', ') : 'None'}
                  </div>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-400">Repairs</div>
                  <div className="mt-1 font-semibold text-emerald-300">
                    {comparison.repairs.length > 0 ? comparison.repairs.join(', ') : 'None'}
                  </div>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-400">Continuing Failures</div>
                  <div className="mt-1 font-semibold text-amber-300">
                    {comparison.continuingFailures.length > 0
                      ? comparison.continuingFailures.join(', ')
                      : 'None'}
                  </div>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-400">Unknowns</div>
                  <div className="mt-1 font-semibold text-slate-200">
                    {comparison.unknowns.length > 0 ? comparison.unknowns.join(', ') : 'None'}
                  </div>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-400">Stable Passes</div>
                  <div className="mt-1 font-semibold text-slate-200">
                    {comparison.stablePasses.length > 0 ? comparison.stablePasses.join(', ') : 'None'}
                  </div>
                </div>
              </div>
              </>
            )}

            {/* Case selector & side-by-side source inspection */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Reviewed Cases
                </h3>
                {candidateReport.results.map(res => (
                  <button
                    key={res.caseId}
                    type="button"
                    onClick={() => setSelectedCaseId(res.caseId)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      selectedCaseId === res.caseId
                        ? 'border-sky-500 bg-sky-500/10 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono text-xs">{res.caseId}</span>
                    <VerdictBadge verdict={res.verdict} />
                  </button>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:col-span-2">
                {[
                  { label: 'Baseline Passages', result: selectedBaseResult },
                  { label: 'Candidate Passages', result: selectedCandResult },
                ].map(({ label, result }) => (
                  <div key={label} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white">{label}</h3>
                      {result && <VerdictBadge verdict={result.verdict} />}
                    </div>
                    {result ? (
                      <>
                        <p className="mt-1 text-xs text-slate-400">{result.reason}</p>
                        <ol className="mt-3 space-y-2">
                          {result.rankedPassages.length === 0 ? (
                            <li className="text-xs text-slate-500">No passages returned.</li>
                          ) : (
                            result.rankedPassages.map(rp => (
                              <li
                                key={`${rp.rank}-${rp.passage.id}`}
                                className="rounded-md border border-slate-800 bg-slate-900/80 p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between text-slate-400">
                                  <span>
                                    #{rp.rank} · Release <strong>{rp.passage.version}</strong> ·{' '}
                                    {rp.passage.heading || 'General'} (line {rp.passage.line})
                                  </span>
                                  <span>score {rp.score}</span>
                                </div>
                                <p className="mt-1.5 text-slate-200">{rp.passage.text}</p>
                              </li>
                            ))
                          )}
                        </ol>
                      </>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">Select a case to inspect.</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Custom Question Probe (excluded from approved suite) */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Custom Question Probe (Excluded from approved suite)
              </h2>
              <p className="text-xs text-slate-400">
                Test wording changes without altering the frozen evaluation suite.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              aria-label="Custom probe question"
              value={probeText}
              onChange={e => setProbeText(e.target.value)}
              placeholder="Enter custom wording to probe..."
              className="min-w-[240px] flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <input
              aria-label="Probe target version"
              value={probeTargetVersion}
              onChange={e => setProbeTargetVersion(e.target.value)}
              className="w-28 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            />
            <button
              type="button"
              onClick={handleRunProbe}
              className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Run Probe
            </button>
          </div>
          {probeResults && (
            <ul className="mt-3 space-y-2">
              {probeResults.map(rp => (
                <li
                  key={rp.passage.id}
                  className="rounded-md border border-slate-800 bg-slate-950 p-2.5 text-xs text-slate-200"
                >
                  <span className="text-slate-400">
                    #{rp.rank} · {rp.passage.version} · {rp.passage.heading} (line {rp.passage.line}) —{' '}
                  </span>
                  {rp.passage.text}
                </li>
              ))}
            </ul>
          )}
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
        </a>
      </footer>
    </div>
  );
}
