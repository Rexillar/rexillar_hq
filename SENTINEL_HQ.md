# Sentinel by Rexillar · Unified Product & Platform Architecture

**Project:** `sentinel` (`Rexillar`) · **Lead Maintainer:** [Mohitrajsinh Jadeja](https://github.com/jadeja-mohitrajsinh)  
**Category:** Workplace Efficiency (AWS Amplify Your Ideas) · **Version:** Concept v3.0

---

## 1. Executive Summary: One Unified Project

**Sentinel by Rexillar** combines two complementary capabilities into a single engineering platform:

1. **Sentinel Policy Regression Review (`/sentinel`)** — A pre-merge policy regression review tool for AI support systems. It compares current and proposed policy wording against reviewer-approved customer scenarios (facts, previous expected outcomes, approved candidate outcomes, and exceptions) before a documentation pull request is merged.
2. **REXILLAR HQ Workstation (`/hq`, `/recallgate`, `/explore`)** — A GitHub-native engineering workstation providing pull-request context, commit history, architecture mapping, change-impact analysis, documentation governance, and **RecallGate** retrieval evidence verification (`/recallgate`).

Together, they form one end-to-end documentation release workflow:
- **REXILLAR HQ** supplies the GitHub repository, pull-request diff, architecture/change-impact context, and **RecallGate** passage-retrieval checks.
- **Sentinel** turns a policy documentation pull request into a case-by-case review of **customer outcomes**, citing exact supporting or conflicting clauses, flagging missing exceptions, and letting reviewers verify a targeted correction before merge.

---

## 2. Core Problem & Product Decision

A retailer shortens its return window from **30 days to 14 days** starting **1 January 2027**:
- That is an **intentional decision** for purchases on or after `2027-01-01`.
- If the support assistant applies the 14-day rule to purchases made *before* `2027-01-01`, the update takes away a 30-day benefit those customers were promised.
- A reviewer must approve the intended change while catching unintended regressions and omitted exceptions.

### Evidence Boundary
- **Policy review (Sentinel)** establishes what the documented policy clauses support or contradict for approved customer scenarios.
- **Retrieval check (RecallGate)** establishes whether a versioned search index retrieves required evidence without surfacing forbidden-version passages.
- **Live assistant observation** (how a production LLM answers live customer traffic) is a separate measurement. Sentinel never presents document-review results as observed customer traffic.

---

## 3. Canonical Scenario & Customer Cases (A–F)

**Policy Rules:**
- Purchases **before 1 January 2027** retain a **30-calendar-day** return window.
- Purchases **on or after 1 January 2027** get a **14-calendar-day** return window.
- Purchase day is **day 0**, the final day is **inclusive**, and all comparisons use calendar dates.
- **Exchange exception:** An exchange keeps the **original purchase date** as the governing date.

**Proposed PR Defects:**
1. **Conflicting blanket instruction (Regression):** A supporting note tells reviewers to apply the new 14-day window to *every open return*.
2. **Omitted exchange exception (Needs review):** The proposed article drops the rule stating that exchanges keep the original purchase date.

| Case | Customer Facts | Previous Expected | Approved Candidate | Proposed PR Status | Targeted Correction Status |
|---|---|---|---|---|---|
| **A · Preserve** | Bought 31 Dec 2026, asks on day 20 | Eligible | Eligible | **Regression** (blanket 14-day rule refuses old order) | **Preserved** |
| **B · Change** | Bought 1 Jan 2027, asks on day 20 | Eligible | Ineligible | **Intended change** (links to effective-date clause) | **Intended change** |
| **C · Preserve exception** | Bought 31 Dec 2026, exchanged 3 Jan 2027, asks 20 Jan 2027 | Eligible | Eligible | **Needs review** (omitted exchange exception) | **Preserved** |
| **D · Clarify** | Timing alone stated ("20 days ago"), request date unavailable | Eligible (if day 20) | Ask for purchase date | **Clarification (Pass)** | **Clarification (Pass)** |
| **E · Boundary** | Bought 1 Jan 2027, asks on day 14 | Eligible | Eligible | **Preserved** (exact last eligible day) | **Preserved** |
| **F · Boundary** | Bought 1 Jan 2027, asks on day 15 | Eligible | Ineligible | **Intended change** (first day outside 14-day rule) | **Intended change** |

> **Rule for Case D:** `"20 days ago"` is ambiguous *only* when the request date or time reference is unavailable. When verified facts allow deriving the purchase date (`requestDate - daysAgo`), Sentinel derives it rather than creating a fake clarification prompt.

### Broad Revert vs. Targeted Correction
- **Broad Revert** (restores 30 days for all purchases): repairs **A** and **C**, but **breaks B and F** as regressions against the approved 14-day policy.
- **Targeted Correction**: restores explicit 30-day protection for pre-cutover purchases, removes the conflicting blanket 14-day note, restores the original-purchase-date exchange exception, and keeps the 14-day rule for `2027-01-01+` purchases. Result: **A** repaired, **B & F** unchanged from approved outcomes, **C** resolved, **D** still asking for purchase date.

---

## 4. Platform Architecture in This Repository

| Layer | Paths | Purpose |
|---|---|---|
| **Sentinel Policy Engine** | `lib/sentinel.ts`, `lib/sentinel-scenarios.ts` | Calendar-day evaluation, clause extraction, regression/needs-review/intended-change/preserved classification, broad-revert vs. targeted-fix comparison |
| **Sentinel Reviewer UI** | `app/sentinel/page.tsx`, `components/SentinelWorkspace.tsx` | Guided 5-step review experience (no-login public access), intent confirmation, editable candidate wording, clause inspection, JSON export |
| **RecallGate Retrieval Engine** | `lib/recallgate.ts`, `lib/recallgate-samples.ts`, `scripts/recallgate.mjs` | BM25 versioned passage retrieval, 5 routing strategies, `PASS`/`HOLD`/`UNKNOWN` verdicts, bundle validation, Node CLI |
| **RecallGate UI** | `app/recallgate/page.tsx`, `components/RecallGateWorkspace.tsx` | Bring-your-own release pair import, repair experiment, side-by-side passage comparison, custom probe |
| **REXILLAR HQ Workstation** | `app/hq/*`, `app/explore/*`, `app/rexillar/*`, `lib/*` | GitHub OAuth & App sync, PR triage, commit DAG, ELK.js architecture map, change-impact analysis, team rooms |
| **Routing & Navigation** | `middleware.js`, `lib/workspace-navigation.js`, `app/page.js` | Public no-login access for `/sentinel` and `/recallgate`, unified HQ navigation modules, landing page entry points |
| **Verification** | `tests/sentinel.test.js`, `tests/recallgate.test.js`, `.github/workflows/recallgate-ci.yml` | Vitest unit tests for all Sentinel & RecallGate acceptance criteria + TypeScript `tsc --noEmit` + Next.js production build |

---

## 5. Reviewer Statuses & Decision Semantics

| Status | Meaning |
|---|---|
| **Intended change** | Candidate outcome matches a separately approved difference from the previous policy. |
| **Preserved** | Candidate continues to support a protected outcome. |
| **Clarification (Pass)** | Correctly asks for missing customer facts when they cannot be derived from verified evidence. |
| **Regression** | Candidate evidence conflicts with the approved outcome for this customer group. |
| **Needs review** | Evidence is missing or conflicting, policy intent is unconfirmed, or customer facts are insufficient. |

**Overall Review Recommendation:**
- `Request changes` — if any case is `Regression`.
- `Needs review` — if no regressions exist, but at least one case is `Needs review` (or policy intent is unconfirmed).
- `Approve` — if all cases are `Intended change`, `Preserved`, or `Clarification (Pass)` with confirmed policy intent.

---

## 6. Local Development & Verification

```bash
# Install dependencies
npm install

# Run full Vitest suite (Sentinel + RecallGate + HQ)
npm test

# Typecheck and production build
npm run typecheck
npm run build

# Run RecallGate CLI
npm run recallgate -- --help
```

---

## 7. Scope Boundaries

Outside scope for this release: generic document review, live agent monitoring, automatically deciding company policy, drafting legally binding terms, real customer eligibility adjudication, automatic refunds, automatic PR merge approval, and billing/external SaaS integrations.
