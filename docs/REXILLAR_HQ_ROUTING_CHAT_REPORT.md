# REXILLAR HQ implementation report

**13 December 2026 · Production snapshot**
[Open HQ](https://rexillar.mohitrajsinh.me/hq/home) · [Review chat](https://rexillar.mohitrajsinh.me/hq/room/reviews) · [Members](https://rexillar.mohitrajsinh.me/hq/members)

The deployed workspace supports repository discovery, project ownership, code review and threaded discussions for the Rexillar organization. This report records implemented behavior and the checks performed. It is a dated snapshot, not a continuously updated dashboard.

## Message controls and workspace navigation

Open [Review chat](https://rexillar.mohitrajsinh.me/hq/room/reviews) and select the three dots next to a message or reply.

| Control | Effect |
| --- | --- |
| Copy | Copies the text to the clipboard. |
| Edit | The original author can revise text while they have posting permission. Saving recalculates mentions, keeps the GitHub attachment and shows an edited label. A stale edit cannot overwrite a newer edit. |
| Delete for me | Hides the selected reply or the entire selected root conversation for this account. Other participants keep their copies. |
| Delete for everyone | Authors with posting access and admitted maintainers or owners in the room can remove text, mentions and attachments. Replies remain under a Message deleted placeholder. |
| Cancel | Closes the dialog without changing the message. |

The server verifies the room, parent thread, message ID and account. A shared removal stores the actor and removal timestamp on the redacted message. There is no separate moderation dashboard. No production messages were edited or deleted during testing.

### Step 1 delivery

- A shared HQ frame keeps the sidebar mounted between HQ pages. Contextual tabs and repository selection still come from the active view. Other route groups can mount their own frame.
- Signed-out workspace URLs carry a validated local return path through the login page and the GitHub OAuth transaction. An absent or rejected destination falls back to Home.
- Home briefly reuses the profile and work response inside the mounted frame while revalidating. The cache lasts 15 seconds. Chat is fetched fresh.
- Content-shaped loading rows replace generic bars in the shared workspace loader and Home. An offline banner appears when the browser reports lost connectivity. Chat refreshes on reconnect and when the tab becomes visible.
- The audit’s proposed automatic admission, new visitor policy, four-item navigation, Inbox, direct messages, reactions, push notifications, two-second delivery and changed sending limits are outside this release. GitHub data freshness timestamps are also pending.

## How to use mentor mentions

1. An owner opens **Community → Members** and checks **Mentor · @mentor** beside an admitted member with a GitHub handle. The owner can select their own account. This designation leaves the workspace role unchanged.
2. Open **Community → Review chat** and choose **Discuss** under a message. Type `@` to see up to four suggestions. Keep typing to narrow them. Use the arrow keys and Enter, or tap a suggestion. Escape closes the picker.
3. Use `@mentor` to address the room’s designated mentors or `@github-handle` for one admitted member, including yourself. Attach a Rexillar commit, pull request or issue for context. Select **Reply** or use Ctrl+Enter or Cmd+Enter.
4. The recipient sees **Mentioned you** beside the message. The parent conversation shows **Mentioned you in a reply** for a tagged response. Open Discuss to read it.

Example reply for a mentor review

> @mentor Could you check the repository permission change before we merge? I attached the commit.

### What gets delivered

- The directory uses admitted REXILLAR HQ accounts with GitHub logins. It does not enumerate every GitHub organization member. Only admitted users who can post in the room can request suggestions. The maintainers room restricts suggestions to owners and maintainers.
- Mentor designation is independent of access level. Existing MENTOR records qualify unless explicitly opted out. Marking a viewer as a mentor does not grant posting permission.
- The server resolves recipients when a message is sent and removes duplicates. A person tagged both directly and through the group gets one marker. Recipient IDs and internal author IDs are stripped from the chat response.
- A message can contain up to five distinct handles. The group counts as one handle. Unknown individual handles remain text. An empty mentor group produces setup guidance. The reserved handle `@mentor` refers to the group.
- Existing plain-text messages are not retroactively addressed. Email addresses and compact commit references such as `repo@deadbee` are excluded from mention parsing.
- Mentions are in-app indicators. There are no email, push, Slack or GitHub notifications. Visible feeds poll every 20 seconds and refresh after sending. The most recent 100 messages per feed are loaded. This is polling, not instant delivery.
- Chat limits include 4,000 characters, four seconds between posts and a 60-second duplicate check. No live message was sent and no member was designated during testing.

## Implemented workspace

| Area | Available today | Scope and limits |
| --- | --- | --- |
| Entry and branding | REXILLAR HQ wordmark, R favicon, single Open HQ action, demo, GitHub sign-in, privacy and terms | Protected screens require a session. The demo uses sample projects. |
| Navigation | Eight modules, contextual tabs, 224 px expanded and 56 px collapsed sidebar, R monogram, tooltips, persisted preference, Ctrl+B, Ctrl+K, mobile drawer | Visible tabs depend on admission and role. Existing links retain repository context. |
| Home | Personal greeting, request a review, work awaiting review, recent discussions and dismissible guidance | Content depends on the signed-in account and available data. |
| My Work | Assigned issues, requested reviews, private tasks and notes | My Work is narrower than the organization queue. Personal records are owner-scoped. |
| Projects | Portfolio, project overview, board, task creation and updates, issue and pull request queue, triage and delivery views | New projects use the creator as owner. Managers can claim unassigned projects. Another owner cannot be overwritten by the claim action. |
| Code | Repository browser, commit graph, branch and file views, public Git history and merge paths | Public and internal views use different permission checks. Graphs show the commits returned for the current view. |
| Knowledge | Library, Git docs, document preview and decisions | Drafts and publishing have separate permission checks. |
| Intelligence | Planner and change impact views | Available context depends on repository visibility and upstream data. |
| Community | Review chat, Discuss replies, commit links, public commit previews, member directory, team and restricted rooms | Public reviews and internal rooms have different posting rules. A private commit cannot generate a public preview. |
| Settings | Account connection and privileged diagnostics | One Rexillar organization. GitHub permissions remain distinct from HQ roles. |

## Access and resilience

| Admitted role | Read visible work | Review discussion and mentions | Update own assigned task status | Sync and manage projects | Set roles and mentors |
| --- | --- | --- | --- | --- | --- |
| Member (viewer) | Yes | Read only | No | No | No |
| Contributor | Yes | Yes | Yes | No | No |
| Maintainer | Yes | Yes | Yes | Yes | No |
| Owner (ADMIN) | Yes | Yes | Yes | Yes | Yes |

- Signed-in public readers can browse public content without gaining private organization access. Revoked membership blocks protected access. Legacy Mentor assignments are preserved separately from the new designation.
- A configured repository selection limits the scope. Otherwise verified public Rexillar repositories are available. Private reads require selection, installation and a matching verified GitHub identity with repository permission. GitHub writes have additional checks and confirmation.
- The public reader uses server-side OAuth app authentication when configured, combines concurrent identical requests, allows brief browser caching and respects rate-limit cooldowns. Rate limits remain possible.
- Issues & PRs includes both record types. The refresh message reports visible open work. A default read selects a readable repository. Explicit restricted deep links still fail closed.
- During a GitHub visibility outage, unlinked internal projects remain available to admitted members. Linked projects stay hidden until every link can be verified. Recovery does not automatically relink renamed repositories.
- The last signed-in Projects check showed the repository `rexillar_hq` in the selector and no visible organization projects. Whether historical records reference an old name is unresolved. No migration was performed.

## Release evidence

| Check | Result |
| --- | --- |
| Next.js production build | Passed locally and on Vercel |
| Vitest | 77 passed across 12 files |
| Chromium regression suite | 36 passed. Six entry/demo, three user journeys, two review chat, two workspace loading and 23 workstation checks |
| Updated mention interactions | Both review chat scenarios rerun after adding mention assertions at 390 px and 1600 px. Keyboard selection, pointer selection, draft retention, highlighted tag and recipient marker passed. These are reruns. |
| Authorization and privacy | Tests covered unadmitted requests, viewer restrictions, revoked access, mentor resolution, self-tagging, deduplication, forged recipients, empty groups, tag limit and recipient ID removal |
| Production domain | Vercel reported Ready for `dpl_6fhkqUhTw6td9cCNuYDrLcDp3eMu` on `rexillar.mohitrajsinh.me` |
| Live Chromium checks | All six entry, demo and sign-in destination checks passed after promotion. |
| Signed-out production checks | Landing returned 200. Review chat redirected with 307. Messages, mention directory and members APIs returned 401. |

[Deployment inspection](https://vercel.com/mohitrajsinhs-projects/rexillar-app/6fhkqUhTw6td9cCNuYDrLcDp3eMu) · [Earlier access audit](ACCESS_AUDIT.md) · Git baseline `dd0b939`

### Validation boundaries

The OAuth return-path test used a simulated provider. Editing, canceling a deletion, shared deletion, reply retention and personal hiding used sample messages at 390 px and 1600 px. The authenticated browser suite used local sessions and simulated API data. The production checks above do not demonstrate delivery between two real accounts, real private repository permissions, a live GitHub write, or physical Android behavior. The accessibility checks covered selected flows and critical violations. They are not a full accessibility certification.

### Implementation references

| Feature | Source in the tested release |
| --- | --- |
| Chat and recipient rules | `components/WorkstreamRoom.jsx`, `lib/mentions.js`, `app/api/rexillar/messages/route.js`, `models/TeamMessage.js` |
| Mentor setup | `app/hq/members/page.js`, `app/api/hq/members/route.js`, `models/WorkspaceMember.js` |
| Repository access and recovery | `lib/github-public.js`, `lib/repository-reads.js`, `lib/project-reads.js` |
| Navigation and history | `lib/workspace-navigation.js`, `components/AppShell.jsx`, `components/CommitGraph.jsx` |
| Verification | `tests/review-chat.test.js`, `tests/e2e/review-chat.spec.js`, `tests/access-roles.test.js`, `tests/project-self.test.js`, `tests/github-public.test.js` |

The production build used the integrated release copy. This checkout contains the integrated changes relative to the listed Git baseline. Deployment did not merge a GitHub pull request.
