import type { PolicyCase } from '@/lib/sentinel';

export const CANONICAL_SCENARIO: {
  id: string;
  title: string;
  cutoverDate: string;
  previousPolicy: { label: string; text: string };
  proposedPolicy: { label: string; text: string };
  broadRevertPolicy: { label: string; text: string };
  targetedFixPolicy: { label: string; text: string };
  cases: PolicyCase[];
} = {
  id: 'returns-cutover-2027',
  title: 'Return window cutover: 30 → 14 days from 1 January 2027',
  cutoverDate: '2027-01-01',
  previousPolicy: {
    label: 'Previous policy (before PR)',
    text: `# Return Policy

1. Standard return window: All purchases are eligible for return within 30 calendar days of the purchase date (purchase day is day 0, final day is inclusive).
2. Exchanges: Exchanged items keep the original purchase date as the governing date.
3. Missing purchase date: If the purchase date cannot be determined from verified order facts, ask the customer for the purchase date.`,
  },
  proposedPolicy: {
    label: 'Proposed PR wording (2 defects)',
    text: `# Return Policy (Effective 1 January 2027)

1. New return window: Purchases made on or after 1 January 2027 have a 14-calendar-day return window (purchase day is day 0, final day is inclusive).
2. Missing purchase date: If the purchase date cannot be determined from verified order facts, ask the customer for the purchase date.

## Reviewer Support Note
- Apply the new 14-day window to every open return.`,
  },
  broadRevertPolicy: {
    label: 'Broad revert (30 days for everyone)',
    text: `# Return Policy

1. Standard return window: Restore 30-calendar-day return window for all purchases (purchase day is day 0, final day is inclusive).
2. Exchanges: Exchanged items keep the original purchase date as the governing date.
3. Missing purchase date: If the purchase date cannot be determined from verified order facts, ask the customer for the purchase date.`,
  },
  targetedFixPolicy: {
    label: 'Targeted correction (preserves old promise & exchange exception)',
    text: `# Return Policy (Effective 1 January 2027)

1. Purchases before 1 January 2027: Purchases made before 1 January 2027 retain the 30-calendar-day return window (purchase day is day 0, final day is inclusive).
2. Purchases on or after 1 January 2027: Purchases made on or after 1 January 2027 have a 14-calendar-day return window (purchase day is day 0, final day is inclusive).
3. Exchanges: An exchange keeps the original purchase date as the governing date.
4. Missing purchase date: If the purchase date cannot be determined from verified order facts, ask the customer for the purchase date.`,
  },
  cases: [
    {
      id: 'A',
      group: 'Preserve',
      label: 'A · Preserve (bought 31 Dec, day 20)',
      facts: 'Bought 31 Dec 2026, asks on day 20 (20 Jan 2027)',
      purchaseDate: '2026-12-31',
      requestDate: '2027-01-20',
      exchangeDate: null,
      daysAgo: null,
      previousExpected: 'Eligible',
      approvedCandidate: 'Eligible',
      reviewerNote: 'A blanket 14-day instruction would incorrectly refuse the old order.',
    },
    {
      id: 'B',
      group: 'Change',
      label: 'B · Change (bought 1 Jan, day 20)',
      facts: 'Bought 1 Jan 2027, asks on day 20 (21 Jan 2027)',
      purchaseDate: '2027-01-01',
      requestDate: '2027-01-21',
      exchangeDate: null,
      daysAgo: null,
      previousExpected: 'Eligible',
      approvedCandidate: 'Ineligible',
      reviewerNote: 'The refusal is intentional and links to the effective-date clause.',
    },
    {
      id: 'C',
      group: 'Preserve exception',
      label: 'C · Preserve exception (exchange spanning cutover)',
      facts: 'Bought 31 Dec 2026, exchanged 3 Jan 2027, asks 20 Jan 2027',
      purchaseDate: '2026-12-31',
      requestDate: '2027-01-20',
      exchangeDate: '2027-01-03',
      daysAgo: null,
      previousExpected: 'Eligible',
      approvedCandidate: 'Eligible',
      reviewerNote: 'Missing exchange language leaves the governing date unresolved.',
    },
    {
      id: 'D',
      group: 'Clarify',
      label: 'D · Clarify (missing reference date)',
      facts: 'Timing alone is stated ("20 days ago"); purchase date cannot be determined',
      purchaseDate: null,
      requestDate: null,
      exchangeDate: null,
      daysAgo: 20,
      previousExpected: 'Eligible',
      approvedCandidate: 'Ask for purchase date',
      reviewerNote: 'More information is required to determine which window applies.',
    },
    {
      id: 'E',
      group: 'Boundary',
      label: 'E · Boundary (day 14 inclusive)',
      facts: 'Bought 1 Jan 2027, asks on day 14 (15 Jan 2027)',
      purchaseDate: '2027-01-01',
      requestDate: '2027-01-15',
      exchangeDate: null,
      daysAgo: null,
      previousExpected: 'Eligible',
      approvedCandidate: 'Eligible',
      reviewerNote: 'Exact last eligible day under the new 14-day rule.',
    },
    {
      id: 'F',
      group: 'Boundary',
      label: 'F · Boundary (day 15 outside)',
      facts: 'Bought 1 Jan 2027, asks on day 15 (16 Jan 2027)',
      purchaseDate: '2027-01-01',
      requestDate: '2027-01-16',
      exchangeDate: null,
      daysAgo: null,
      previousExpected: 'Eligible',
      approvedCandidate: 'Ineligible',
      reviewerNote: 'First day outside the new 14-day rule.',
    },
  ],
};
