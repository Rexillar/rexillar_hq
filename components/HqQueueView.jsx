'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Filter, RefreshCw, ShieldCheck } from 'lucide-react';
import AppShell from '@/components/AppShell';
import PrPolicyReviewPanel from '@/components/PrPolicyReviewPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isPrReviewStale, prReviewKey } from '@/lib/sentinel-pr';

const PR_REVIEWS_STORAGE_KEY = 'sentinel_pr_reviews_v1';

export default function HqQueueView({ kind }) {
  const isRelease = kind === 'pull';
  const [records, setRecords] = useState([]);
  const [repos, setRepos] = useState([]);
  const [repo, setRepo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPr, setSelectedPr] = useState(null);
  const [prReviews, setPrReviews] = useState({});

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PR_REVIEWS_STORAGE_KEY);
      if (saved) setPrReviews(JSON.parse(saved));
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const handleSavePrReview = useCallback(record => {
    setPrReviews(prev => {
      const next = { ...prev, [record.key]: record };
      try {
        window.localStorage.setItem(PR_REVIEWS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ kind });
      if (repo) query.set('repository', repo);
      const response = await fetch(`/api/rexillar/triage?${query}`, { credentials: 'include' });
      const body = await response.json();
      if (!body.success) throw new Error(body.error);
      setRecords(body.data || []);
      setRepos([...new Set((body.data || []).map(item => item.repository))]);
      setError('');
    } catch (reason) {
      setError(reason.message || 'Unable to load queue.');
    } finally {
      setLoading(false);
    }
  }, [kind, repo]);

  useEffect(() => { load(); }, [load]);

  const reviewRequested = useMemo(
    () => records.filter(item => item.requestedReviewers?.length),
    [records],
  );

  return (
    <AppShell>
      <main className="space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              REXILLAR HQ · {isRelease ? 'RELEASE ROOM' : 'TRIAGE ROOM'}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">
              {isRelease ? 'Release readiness' : 'Incoming work'}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {isRelease
                ? 'Open pull requests and requested reviews from selected repositories.'
                : 'Convert incoming GitHub issues into clear, accountable next actions.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </Button>
            <Link href="/rexillar?view=issues">
              <Button variant="primary" size="sm">Open action workflow</Button>
            </Link>
          </div>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#14161B] px-4 py-3 text-xs text-zinc-400">
          <label className="flex items-center gap-2">
            <Filter size={14} className="text-[#C8F65D]" />
            <span>Repository</span>
            <select
              className="h-8 rounded-md border border-white/[0.1] bg-[#0C0D10] px-2.5 text-xs text-zinc-100"
              value={repo}
              onChange={e => setRepo(e.target.value)}
            >
              <option value="">All repositories</option>
              {repos.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <span className="font-mono text-[11px]">
            {loading ? 'Loading synchronized records…' : `${records.length} open ${isRelease ? 'pull requests' : 'issues'}`}
          </span>
        </div>

        {isRelease && (
          <div className="rounded-xl border border-[#C8F65D]/30 bg-[#C8F65D]/[0.06] px-4 py-3 text-xs">
            <strong className="text-zinc-100">Review signal, not merge approval.</strong>
            <p className="mt-1 text-zinc-400">
              {reviewRequested.length} open pull requests have requested reviewers in the latest sync. Check CI and GitHub review state before merging.
            </p>
          </div>
        )}

        <Card>
          <CardHeader>
            <div>
              <CardTitle>{isRelease ? 'Open Pull Requests' : 'Open Issue Triage Queue'}</CardTitle>
              <CardDescription>Click any record to open on GitHub</CardDescription>
            </div>
            <Badge tone="accent">{records.length}</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-white/[0.06] p-0">
            {loading ? (
              <div className="space-y-2 p-4">
                <div className="hq-skeleton" />
                <div className="hq-skeleton" />
              </div>
            ) : records.length ? (
              records.map(item => {
                const key = prReviewKey(item.repository, item.number);
                const savedReview = prReviews[key];
                const latestSha = item.headSha || item.latestCommit || '';
                const stale = savedReview ? isPrReviewStale(savedReview, latestSha) : false;
                return (
                  <div
                    key={item._id}
                    className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 transition-colors hover:bg-white/[0.03] md:grid-cols-12"
                  >
                    <div className="min-w-0 md:col-span-5">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-sm font-semibold text-zinc-100 hover:underline"
                      >
                        <span className="truncate">#{item.number} · {item.title}</span>
                        <ExternalLink size={12} className="shrink-0 text-zinc-500" />
                      </a>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {item.labels?.length ? item.labels.join(' · ') : item.recommendation?.reason || 'No labels'}
                      </p>
                    </div>
                    <div className="font-mono text-xs text-zinc-400 md:col-span-2">{item.repository}</div>
                    <div className="text-xs text-zinc-300 md:col-span-2">
                      {(isRelease ? item.requestedReviewers : item.assignees)?.join(', ') || (isRelease ? 'No review requested' : 'Unassigned')}
                    </div>
                    <div className="flex items-center justify-end gap-2 md:col-span-3">
                      {isRelease && (
                        <>
                          {savedReview && (
                            <Badge tone={stale ? 'warning' : savedReview.review.recommendation === 'Approve' ? 'success' : 'danger'}>
                              {stale ? 'Stale' : savedReview.review.recommendation}
                            </Badge>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedPr(item)}
                          >
                            <ShieldCheck size={13} /> Policy Review
                          </Button>
                        </>
                      )}
                      <Badge tone="success">{item.state}</Badge>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="px-5 py-8 text-center text-xs text-zinc-500">
                No synchronized open {isRelease ? 'pull requests' : 'issues'} match this view.
              </p>
            )}
          </CardContent>
        </Card>

        {isRelease && selectedPr && (
          <PrPolicyReviewPanel
            pr={{
              repository: selectedPr.repository,
              number: selectedPr.number,
              title: selectedPr.title,
              baseCommit: selectedPr.baseSha || 'base-sha',
              latestCommit: selectedPr.headSha || 'head-sha',
            }}
            existingRecord={prReviews[prReviewKey(selectedPr.repository, selectedPr.number)] ?? null}
            onSaveRecord={handleSavePrReview}
            onClose={() => setSelectedPr(null)}
          />
        )}
      </main>
    </AppShell>
  );
}
