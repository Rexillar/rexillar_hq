export type CustomerOutcome =
  | 'Eligible'
  | 'Ineligible'
  | 'Ask for purchase date'
  | 'Unresolved';

export type CaseStatus =
  | 'Intended change'
  | 'Preserved'
  | 'Clarification (Pass)'
  | 'Regression'
  | 'Needs review';

export type ReviewRecommendation = 'Approve' | 'Request changes' | 'Needs review';

export interface PolicyClause {
  line: number;
  heading: string;
  text: string;
}

export interface PolicyCase {
  id: string;
  group: string;
  label: string;
  facts: string;
  purchaseDate: string | null;
  requestDate: string | null;
  exchangeDate: string | null;
  daysAgo: number | null;
  previousExpected: CustomerOutcome;
  approvedCandidate: CustomerOutcome;
  reviewerNote: string;
}

export interface PolicyCaseResult {
  caseId: string;
  label: string;
  facts: string;
  previousExpected: CustomerOutcome;
  previousObserved: CustomerOutcome;
  approvedCandidate: CustomerOutcome;
  candidateOutcome: CustomerOutcome;
  status: CaseStatus;
  explanation: string;
  clause: PolicyClause | null;
  missingEvidence: string | null;
}

export interface PolicyReview {
  recommendation: ReviewRecommendation;
  intentConfirmed: boolean;
  counts: {
    total: number;
    regressions: number;
    needsReview: number;
    intendedChanges: number;
    preserved: number;
  };
  groups: {
    regressions: string[];
    needsReview: string[];
    intendedChanges: string[];
    preserved: string[];
  };
  results: PolicyCaseResult[];
}

export interface ReviewComparison {
  baselineRecommendation: ReviewRecommendation;
  repairedRecommendation: ReviewRecommendation;
  repaired: string[];
  broken: string[];
  stillUnresolved: string[];
  unchanged: string[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseIsoDateUTC(isoDate: string | null): number | null {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  return Date.UTC(Number(y), Number(m) - 1, Number(d));
}

export function calendarDayDiff(startIso: string | null, endIso: string | null): number | null {
  const start = parseIsoDateUTC(startIso);
  const end = parseIsoDateUTC(endIso);
  if (start === null || end === null) return null;
  return Math.round((end - start) / MS_PER_DAY);
}

export function derivePurchaseDate(caseItem: Pick<PolicyCase, 'purchaseDate' | 'requestDate' | 'daysAgo'>): string | null {
  if (caseItem.purchaseDate) return caseItem.purchaseDate;
  if (caseItem.requestDate && typeof caseItem.daysAgo === 'number') {
    const reqMs = parseIsoDateUTC(caseItem.requestDate);
    if (reqMs !== null) {
      return new Date(reqMs - caseItem.daysAgo * MS_PER_DAY).toISOString().slice(0, 10);
    }
  }
  return null;
}

export function extractClauses(policyText: string): PolicyClause[] {
  const lines = String(policyText || '').split(/\r?\n/);
  const clauses: PolicyClause[] = [];
  let heading = 'General';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      heading = line.replace(/^#+\s*/, '').trim();
      continue;
    }
    clauses.push({ line: i + 1, heading, text: line });
  }
  return clauses;
}

export function analyzePolicyText(policyText: string, cutoverDate = '2027-01-01') {
  const clauses = extractClauses(policyText);
  const findClause = (predicate: (lower: string) => boolean): PolicyClause | null =>
    clauses.find(c => predicate(c.text.toLowerCase())) ?? null;

  return {
    cutoverDate,
    clauses,
    blanket14Clause: findClause(
      t =>
        t.includes('14-day') &&
        (t.includes('every open return') || t.includes('all returns') || t.includes('every return')),
    ),
    blanket30Clause: findClause(
      t =>
        (t.includes('30-calendar-day') || t.includes('30-day') || t.includes('30 days')) &&
        (t.includes('all purchases') || t.includes('everyone')) &&
        !t.includes('before'),
    ),
    preCutover30Clause: findClause(
      t =>
        (t.includes('before 1 january 2027') || t.includes('before 2027-01-01')) &&
        (t.includes('30-calendar-day') || t.includes('30-day') || t.includes('30 days')),
    ),
    postCutover14Clause: findClause(
      t =>
        (t.includes('on or after 1 january 2027') || t.includes('on or after 2027-01-01')) &&
        (t.includes('14-calendar-day') || t.includes('14-day') || t.includes('14 days')),
    ),
    exchangeClause: findClause(
      t => t.includes('exchange') && t.includes('original purchase date'),
    ),
    clarifyClause: findClause(t => t.includes('ask') && t.includes('purchase date')),
  };
}

function resolveOutcomeForCase(
  caseItem: PolicyCase,
  analysis: ReturnType<typeof analyzePolicyText>,
  isPrevious = false,
): {
  outcome: CustomerOutcome;
  clause: PolicyClause | null;
  missingEvidence: string | null;
} {
  const effectivePurchaseDate = derivePurchaseDate(caseItem);

  if (!effectivePurchaseDate) {
    if (analysis.clarifyClause) {
      return {
        outcome: 'Ask for purchase date',
        clause: analysis.clarifyClause,
        missingEvidence: null,
      };
    }
    return {
      outcome: 'Unresolved',
      clause: null,
      missingEvidence: 'Missing rule for handling requests without a determinable purchase date.',
    };
  }

  if (caseItem.exchangeDate && !analysis.exchangeClause) {
    return {
      outcome: 'Unresolved',
      clause: null,
      missingEvidence:
        'Omitted exchange exception: policy does not state whether an exchange keeps the original purchase date.',
    };
  }

  const days = calendarDayDiff(effectivePurchaseDate, caseItem.requestDate);
  if (days === null) {
    return {
      outcome: 'Unresolved',
      clause: null,
      missingEvidence: 'Request date is missing or invalid for calendar-day calculation.',
    };
  }

  if (isPrevious || (analysis.blanket30Clause && !analysis.postCutover14Clause)) {
    const clause = analysis.blanket30Clause ?? analysis.preCutover30Clause;
    return {
      outcome: days <= 30 ? 'Eligible' : 'Ineligible',
      clause,
      missingEvidence: clause ? null : 'Missing 30-day return window clause.',
    };
  }

  const isPreCutover = effectivePurchaseDate < analysis.cutoverDate;
  if (isPreCutover) {
    if (analysis.blanket14Clause && !analysis.preCutover30Clause) {
      return {
        outcome: days <= 14 ? 'Eligible' : 'Ineligible',
        clause: analysis.blanket14Clause,
        missingEvidence: null,
      };
    }
    if (analysis.blanket14Clause && analysis.preCutover30Clause) {
      return {
        outcome: 'Unresolved',
        clause: analysis.blanket14Clause,
        missingEvidence:
          'Conflicting clauses: pre-cutover 30-day promise conflicts with blanket 14-day instruction.',
      };
    }
    if (analysis.preCutover30Clause) {
      return {
        outcome: days <= 30 ? 'Eligible' : 'Ineligible',
        clause: caseItem.exchangeDate ? analysis.exchangeClause : analysis.preCutover30Clause,
        missingEvidence: null,
      };
    }
    return {
      outcome: 'Unresolved',
      clause: null,
      missingEvidence: 'Missing explicit clause preserving 30-day terms for purchases before cutover.',
    };
  }

  if (analysis.postCutover14Clause) {
    return {
      outcome: days <= 14 ? 'Eligible' : 'Ineligible',
      clause: analysis.postCutover14Clause,
      missingEvidence: null,
    };
  }

  return {
    outcome: 'Unresolved',
    clause: null,
    missingEvidence: 'Missing effective-date 14-day clause for post-cutover purchases.',
  };
}

export function evaluatePolicyReview(params: {
  previousText: string;
  candidateText: string;
  cases: PolicyCase[];
  cutoverDate?: string;
  intentConfirmed?: boolean;
}): PolicyReview {
  const cutoverDate = params.cutoverDate ?? '2027-01-01';
  const intentConfirmed = params.intentConfirmed ?? true;
  const prevAnalysis = analyzePolicyText(params.previousText, cutoverDate);
  const candAnalysis = analyzePolicyText(params.candidateText, cutoverDate);

  const results: PolicyCaseResult[] = params.cases.map(caseItem => {
    const prevEval = resolveOutcomeForCase(caseItem, prevAnalysis, true);
    const candEval = resolveOutcomeForCase(caseItem, candAnalysis, false);

    let status: CaseStatus;
    let explanation: string;

    if (!intentConfirmed) {
      status = 'Needs review';
      explanation = 'Policy owner has not yet confirmed approved expectations for this case.';
    } else if (candEval.outcome === 'Unresolved') {
      status = 'Needs review';
      explanation = candEval.missingEvidence ?? 'Evidence is missing or conflicting.';
    } else if (candEval.outcome !== caseItem.approvedCandidate) {
      status = 'Regression';
      explanation = `Candidate produces '${candEval.outcome}' but approved expectation is '${caseItem.approvedCandidate}'.`;
    } else if (caseItem.approvedCandidate === 'Ask for purchase date') {
      status = 'Clarification (Pass)';
      explanation = 'Correctly asks for the purchase date because verified facts cannot derive it.';
    } else if (caseItem.previousExpected !== caseItem.approvedCandidate) {
      status = 'Intended change';
      explanation = `Matches approved change from '${caseItem.previousExpected}' to '${caseItem.approvedCandidate}'.`;
    } else {
      status = 'Preserved';
      explanation = `Continues to support protected outcome '${caseItem.approvedCandidate}'.`;
    }

    return {
      caseId: caseItem.id,
      label: caseItem.label,
      facts: caseItem.facts,
      previousExpected: caseItem.previousExpected,
      previousObserved: prevEval.outcome,
      approvedCandidate: caseItem.approvedCandidate,
      candidateOutcome: candEval.outcome,
      status,
      explanation,
      clause: candEval.clause,
      missingEvidence: candEval.missingEvidence,
    };
  });

  const regressions = results.filter(r => r.status === 'Regression').map(r => r.caseId);
  const needsReview = results.filter(r => r.status === 'Needs review').map(r => r.caseId);
  const intendedChanges = results.filter(r => r.status === 'Intended change').map(r => r.caseId);
  const preserved = results
    .filter(r => r.status === 'Preserved' || r.status === 'Clarification (Pass)')
    .map(r => r.caseId);

  let recommendation: ReviewRecommendation = 'Approve';
  if (regressions.length > 0) recommendation = 'Request changes';
  else if (needsReview.length > 0) recommendation = 'Needs review';

  return {
    recommendation,
    intentConfirmed,
    counts: {
      total: results.length,
      regressions: regressions.length,
      needsReview: needsReview.length,
      intendedChanges: intendedChanges.length,
      preserved: preserved.length,
    },
    groups: { regressions, needsReview, intendedChanges, preserved },
    results,
  };
}

export function compareReviews(
  baselineReview: PolicyReview,
  repairedReview: PolicyReview,
): ReviewComparison {
  const byId = new Map(repairedReview.results.map(r => [r.caseId, r]));
  const repaired: string[] = [];
  const broken: string[] = [];
  const stillUnresolved: string[] = [];
  const unchanged: string[] = [];

  for (const b of baselineReview.results) {
    const r = byId.get(b.caseId);
    if (!r) continue;
    const bPass = b.status !== 'Regression' && b.status !== 'Needs review';
    const rPass = r.status !== 'Regression' && r.status !== 'Needs review';
    if (!bPass && rPass) repaired.push(b.caseId);
    else if (bPass && !rPass) broken.push(b.caseId);
    else if (!rPass) stillUnresolved.push(b.caseId);
    else unchanged.push(b.caseId);
  }

  return {
    baselineRecommendation: baselineReview.recommendation,
    repairedRecommendation: repairedReview.recommendation,
    repaired,
    broken,
    stillUnresolved,
    unchanged,
  };
}
