import {
  evaluatePolicyReview,
  type PolicyCase,
  type PolicyReview,
} from '@/lib/sentinel';
import { CANONICAL_SCENARIO } from '@/lib/sentinel-scenarios';

export interface PrPolicyReviewRecord {
  key: string;
  repository: string;
  prNumber: number;
  prTitle: string;
  baseCommit: string;
  latestCommit: string;
  policyDocPath: string;
  caseRevision: string;
  advisory: true;
  createdAt: string;
  review: PolicyReview;
  draftComment: string;
}

export function prReviewKey(repository: string, prNumber: number): string {
  return `${repository}#${prNumber}`;
}

export function isPrReviewStale(
  record: PrPolicyReviewRecord,
  currentLatestCommit: string,
): boolean {
  if (!currentLatestCommit) return false;
  return record.latestCommit !== currentLatestCommit;
}

export function buildCorrectionDraft(
  repository: string,
  prNumber: number,
  policyDocPath: string,
  review: PolicyReview,
): string {
  const issues = review.results.filter(
    r => r.status === 'Regression' || r.status === 'Needs review',
  );
  if (issues.length === 0) {
    return `Sentinel Policy Review (Advisory) for ${repository}#${prNumber} (${policyDocPath}):\nAll ${review.counts.total} approved customer cases pass (${review.recommendation}).`;
  }

  const lines = [
    `Sentinel Policy Review (Advisory) for ${repository}#${prNumber} (${policyDocPath}):`,
    `Recommendation: ${review.recommendation}`,
    '',
    'Findings requiring attention before merge:',
  ];
  for (const item of issues) {
    const cite = item.clause
      ? `Cited clause (line ${item.clause.line}): "${item.clause.text}"`
      : `Missing evidence: ${item.missingEvidence ?? 'No matching clause'}`;
    lines.push(`- [${item.status}] ${item.label}: ${item.explanation} (${cite})`);
  }
  return lines.join('\n');
}

export function runPrPolicyReview(params: {
  repository: string;
  prNumber: number;
  prTitle: string;
  baseCommit: string;
  latestCommit: string;
  policyDocPath: string;
  previousText: string;
  candidateText: string;
  cases?: PolicyCase[];
  caseRevision?: string;
  intentConfirmed?: boolean;
}): PrPolicyReviewRecord {
  const cases = params.cases ?? CANONICAL_SCENARIO.cases;
  const caseRevision = params.caseRevision ?? CANONICAL_SCENARIO.id;
  const review = evaluatePolicyReview({
    previousText: params.previousText,
    candidateText: params.candidateText,
    cases,
    cutoverDate: CANONICAL_SCENARIO.cutoverDate,
    intentConfirmed: params.intentConfirmed ?? true,
  });

  return {
    key: prReviewKey(params.repository, params.prNumber),
    repository: params.repository,
    prNumber: params.prNumber,
    prTitle: params.prTitle,
    baseCommit: params.baseCommit,
    latestCommit: params.latestCommit,
    policyDocPath: params.policyDocPath,
    caseRevision,
    advisory: true,
    createdAt: new Date().toISOString(),
    review,
    draftComment: buildCorrectionDraft(
      params.repository,
      params.prNumber,
      params.policyDocPath,
      review,
    ),
  };
}
