# REXILLAR HQ audit fixes

13 December 2026

## Daily workflow

1. Open **Settings → Rexillar access**. Check your signed-in GitHub handle, HQ membership and discussion access. An admitted user can select a readable repository to check sync and publishing eligibility.
2. Use **Home → Today** for pending reviews. Go to **My Work → Personal** for your private tasks or **Find work** to browse public issues as a public reader.
3. Select **Request a review**. Paste a public Rexillar commit or pull request and ask a focused question. Eligible team members can choose a reviewer or ask the room. Everyone signed in with access to Reviews can see the request. Keep private changes out of this room.
4. Open **Home → Inbox** to return to a mention, review, reply or assignment. **Mark done** only affects your Inbox. The requester or assigned reviewer can **Resolve review** or **Reopen review** inside the discussion. Neither action changes GitHub.
5. Use **Documentation** to open Markdown files, filter paths instantly or search file contents. On mobile, open the file drawer to switch documents.

## Engineering changes

| Area | Behavior | Evidence |
| --- | --- | --- |
| GitHub sync | Fetch all issue and pull pages, exclude duplicate PR representations, then reconcile the cache. A failed read keeps previous records. Concurrent refreshes use a per-repository lease. | `tests/hq-reliability.test.js` checks 0, 99, 100, 101 and 250 records, mixed feeds, overlapping pages, a failed second page and a busy lease. |
| Webhooks | Validate signatures, read current state for the affected repository and mark delivery complete after processing. A 503 requires redelivery. | `tests/hq-events.test.js` checks invalid, repeated, failed and outdated events. |
| Access | Public reading, team roles and GitHub writes remain separate. The previous HQ repository name resolves only against verified GitHub identity. No bulk rename or role migration runs. | `tests/repository-reads.test.js`, `tests/github-write-access.test.js`, `tests/hq-reliability.test.js` |
| Collaboration | A review is a thread with a stable link, optional reviewer and Open or Resolved state. Delivery IDs make retries idempotent. Updates invalidate visible rooms, with polling if streams fail. Drafts are scoped to account, room and thread in the browser tab for up to 12 hours. | `tests/review-chat.test.js`, `tests/hq-events.test.js`, `tests/e2e/workstation.spec.js` |
| Documentation | The editor loads on demand. Content search sends one browser request per batch of up to 30 files. The server verifies access and current tree membership, then reuses unchanged blob text for up to five minutes on a warm instance. Cold searches can still require a GitHub read per file. | `tests/documentation-api.test.js`, `tests/hq-reliability.test.js`, `tests/e2e/workstation.spec.js` |

## Release verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e -- --workers=2`. Confirm CI, preview checks and the production alias against the merged tree. Compare the published files to the Documentation release at `fdaf5e0` before any rollback.

Browser fixtures cover responsive layouts, critical accessibility checks, private route protection, review retries and older thread links. They do not establish live owner access, real two-account private repository isolation, webhook configuration, two-device delivery latency or physical Android keyboard behavior. For live acceptance, use separately authorized accounts and a designated test repository. Confirm revocation in an open tab and record delivery timing without logging message bodies or credentials.
