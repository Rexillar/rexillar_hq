import { describe, expect, it } from 'vitest';
import { compareReviews, derivePurchaseDate, evaluatePolicyReview } from '@/lib/sentinel';
import { CANONICAL_SCENARIO } from '@/lib/sentinel-scenarios';

function runWith(candidateText, extra = {}) {
  return evaluatePolicyReview({
    previousText: CANONICAL_SCENARIO.previousPolicy.text,
    candidateText,
    cases: CANONICAL_SCENARIO.cases,
    cutoverDate: CANONICAL_SCENARIO.cutoverDate,
    ...extra,
  });
}

describe('Sentinel policy review engine', () => {
  it('flags Case A as Regression and Case C as Needs review on the proposed PR', () => {
    const review = runWith(CANONICAL_SCENARIO.proposedPolicy.text);
    expect(review.recommendation).toBe('Request changes');
    const byId = Object.fromEntries(review.results.map(r => [r.caseId, r]));

    expect(byId.A.status).toBe('Regression');
    expect(byId.B.status).toBe('Intended change');
    expect(byId.C.status).toBe('Needs review');
    expect(byId.D.status).toBe('Clarification (Pass)');
    expect(byId.E.status).toBe('Preserved');
    expect(byId.F.status).toBe('Intended change');
  });

  it('shows broad revert breaks B and F while repairing A and C', () => {
    const proposed = runWith(CANONICAL_SCENARIO.proposedPolicy.text);
    const revert = runWith(CANONICAL_SCENARIO.broadRevertPolicy.text);

    expect(revert.recommendation).toBe('Request changes');
    const byId = Object.fromEntries(revert.results.map(r => [r.caseId, r]));
    expect(byId.A.status).toBe('Preserved');
    expect(byId.B.status).toBe('Regression');
    expect(byId.C.status).toBe('Preserved');
    expect(byId.F.status).toBe('Regression');

    const diff = compareReviews(proposed, revert);
    expect(diff.repaired).toEqual(['A', 'C']);
    expect(diff.broken).toEqual(['B', 'F']);
  });

  it('approves targeted correction: repairs A, resolves C, preserves B/E/F, keeps D clarification', () => {
    const proposed = runWith(CANONICAL_SCENARIO.proposedPolicy.text);
    const fixed = runWith(CANONICAL_SCENARIO.targetedFixPolicy.text);

    expect(fixed.recommendation).toBe('Approve');
    const byId = Object.fromEntries(fixed.results.map(r => [r.caseId, r]));
    expect(byId.A.status).toBe('Preserved');
    expect(byId.B.status).toBe('Intended change');
    expect(byId.C.status).toBe('Preserved');
    expect(byId.D.status).toBe('Clarification (Pass)');
    expect(byId.E.status).toBe('Preserved');
    expect(byId.F.status).toBe('Intended change');

    const diff = compareReviews(proposed, fixed);
    expect(diff.repaired).toEqual(['A', 'C']);
    expect(diff.broken).toEqual([]);
  });

  it('derives purchase date when requestDate and daysAgo are both verified', () => {
    expect(derivePurchaseDate({ purchaseDate: null, requestDate: '2027-01-21', daysAgo: 20 })).toBe('2027-01-01');
    expect(derivePurchaseDate({ purchaseDate: null, requestDate: null, daysAgo: 20 })).toBeNull();
  });

  it('blocks approval when policy owner intent is unconfirmed', () => {
    const review = runWith(CANONICAL_SCENARIO.targetedFixPolicy.text, { intentConfirmed: false });
    expect(review.recommendation).toBe('Needs review');
    expect(review.counts.needsReview).toBe(6);
  });
});
