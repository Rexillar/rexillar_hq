# Sentinel by Rexillar · Implementation Summary

**Project:** `sentinel` (`v3.0.0`) · **Maintainer:** [Mohitrajsinh Jadeja](https://github.com/jadeja-mohitrajsinh) · **Organization:** [Rexillar](https://github.com/Rexillar)

---

## 1. What Was Implemented

Sentinel integrates **policy regression review**, **RecallGate retrieval checks**, and **REXILLAR HQ PR workflows** into one Next.js workstation.

| Capability | Route / Entry | Core Files |
|---|---|---|
| **Sentinel Policy Review** | `/sentinel` (public, no login) | `lib/sentinel.ts`, `lib/sentinel-scenarios.ts`, `components/SentinelWorkspace.tsx`, `app/sentinel/page.tsx` |
| **HQ PR Policy Review Panel** | `/hq/release` (inside PR queue) | `lib/sentinel-pr.ts`, `components/PrPolicyReviewPanel.tsx`, `components/HqQueueView.jsx` |
| **RecallGate Retrieval Check** | `/recallgate` (public, no login) | `lib/recallgate.ts`, `lib/recallgate-samples.ts`, `components/RecallGateWorkspace.tsx`, `app/recallgate/page.tsx` |
| **RecallGate Node CLI & CI** | `npm run recallgate` | `scripts/recallgate.mjs`, `.github/workflows/recallgate-ci.yml` |
| **HQ Routing & Landing** | `/`, `middleware.js` | `app/page.js`, `middleware.js`, `lib/workspace-navigation.js` |

---

## 2. Sentinel Policy Engine (`lib/sentinel.ts`)

- **Canonical Scenario (`lib/sentinel-scenarios.ts`):** `2027-01-01` return-window cutover (`30 → 14 days`), calendar-day math (`day 0`, inclusive final day), exchange exception (keeps original purchase date), and 6 customer cases (`A`–`F`).
- **Date Derivation:** `derivePurchaseDate` computes the purchase date from `requestDate - daysAgo` when both are verified, avoiding fake clarification prompts.
- **Finding Statuses:** `Intended change`, `Preserved`, `Clarification (Pass)`, `Regression`, `Needs review`.
- **Recommendations:** `Request changes` (any `Regression`) > `Needs review` (any `Needs review` or unconfirmed intent) > `Approve`.
- **Repair Comparison:** `compareReviews` compares `Proposed PR`, `Broad Revert` (breaks `B` and `F`), and `Targeted Correction` (repairs `A`, resolves `C`, preserves `B`/`E`/`F`, keeps `D` clarification) against the same cases and approved intent.

---

## 3. HQ PR Review Integration (`lib/sentinel-pr.ts`, `components/PrPolicyReviewPanel.tsx`)

- **Manual Advisory Action:** Open any PR in `/hq/release` and click **Policy Review** → **Run policy review**.
- **Stored Record:** Keyed by `repository#prNumber`, recording `baseCommit`, `latestCommit`, `policyDocPath`, `caseRevision`, `advisory: true`, and `draftComment`.
- **Stale Detection:** `isPrReviewStale(record, latestCommit)` flags reviews when the PR's head commit changes and prompts a rerun on the same cases.
- **Confirmed Drafts:** `buildCorrectionDraft` generates a clause-cited review comment; copying/posting requires explicit reviewer confirmation.

---

## 4. RecallGate Retrieval Engine (`lib/recallgate.ts`, `scripts/recallgate.mjs`)

- **Validation & Hashing:** Synchronous SHA-256 (`sha256Hex`), 2 MB UTF-8 limit, Markdown paragraph chunking with headings/lines, 1–100 case suite validation, `supportedVersions`, and `versionAliases`.
- **Strategies:** `mixed`, `newest`, `route_version`, `route_version_class`, and `expanded` (disabled by default for user-imported material).
- **Verdicts & Exit Codes:** `PASS` (`0`), `HOLD` (`1`), `UNKNOWN` (`2`) with `HOLD > UNKNOWN > PASS`.
- **Report Re-evaluation:** `validateReportBundle` and `reevaluateReport` recompute verdicts from saved observations and warn on mismatches.

---

## 5. Run & Verify Locally

```powershell
# Run all 23 Vitest test files (138 tests)
npm test

# Typecheck and production build
npm run typecheck
npm run build

# Start local server (http://localhost:3000)
npm run start

# Run RecallGate CLI
npm run recallgate -- --help
```

- **Local routes:** `http://localhost:3000/sentinel`, `http://localhost:3000/recallgate`, `http://localhost:3000/hq/release`
- **Evidence boundary:** Policy and retrieval reviews evaluate documented clauses and indexed passages, not live production customer traffic.
