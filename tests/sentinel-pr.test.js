import { describe, expect, it } from 'vitest';
import {
  buildCorrectionDraft,
  isPrReviewStale,
  prReviewKey,
  runPrPolicyReview,
} from '@/lib/sentinel-pr';
import { CANONICAL_SCENARIO } from '@/lib/sentinel-scenarios';

describe('Sentinel PR policy review integration', () => {
  it('stores advisory review against repository, PR number, commits, and case revision', () => {
    const record = runPrPolicyReview({
      repository: 'Rexillar/docs',
      prNumber: 42,
      prTitle: 'Update return window to 14 days',
      baseCommit: 'abc1111',
      latestCommit: 'def2222',
      policyDocPath: 'docs/return-policy.md',
      previousText: CANONICAL_SCENARIO.previousPolicy.text,
      candidateText: CANONICAL_SCENARIO.proposedPolicy.text,
    });

    expect(record.key).toBe(prReviewKey('Rexillar/docs', 42));
    expect(record.advisory).toBe(true);
    expect(record.baseCommit).toBe('abc1111');
    expect(record.latestCommit).toBe('def2222');
    expect(record.caseRevision).toBe(CANONICAL_SCENARIO.id);
    expect(record.review.recommendation).toBe('Request changes');
    expect(record.draftComment).toContain('[Regression]');
    expect(record.draftComment).toContain('[Needs review]');
  });

  it('marks review stale when latest PR commit changes and clears stale on rerun', () => {
    const first = runPrPolicyReview({
      repository: 'Rexillar/docs',
      prNumber: 42,
      prTitle: 'Update return window to 14 days',
      baseCommit: 'abc1111',
      latestCommit: 'def2222',
      policyDocPath: 'docs/return-policy.md',
      previousText: CANONICAL_SCENARIO.previousPolicy.text,
      candidateText: CANONICAL_SCENARIO.proposedPolicy.text,
    });

    expect(isPrReviewStale(first, 'def2222')).toBe(false);
    expect(isPrReviewStale(first, 'ghi3333')).toBe(true);

    const rerun = runPrPolicyReview({
      repository: 'Rexillar/docs',
      prNumber: 42,
      prTitle: 'Update return window to 14 days',
      baseCommit: 'abc1111',
      latestCommit: 'ghi3333',
      policyDocPath: 'docs/return-policy.md',
      previousText: CANONICAL_SCENARIO.previousPolicy.text,
      candidateText: CANONICAL_SCENARIO.targetedFixPolicy.text,
    });

    expect(isPrReviewStale(rerun, 'ghi3333')).toBe(false);
    expect(rerun.review.recommendation).toBe('Approve');
    expect(
      buildCorrectionDraft('Rexillar/docs', 42, 'docs/return-policy.md', rerun.review),
    ).toContain('All 6 approved customer cases pass');
  });
});
