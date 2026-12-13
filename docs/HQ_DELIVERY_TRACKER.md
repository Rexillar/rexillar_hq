# Rexillar HQ delivery tracker

[Current PRD issue list and release order](DAILY_WORKSPACE_BACKLOG.md) · 13 December 2026

## Earlier delivery notes · 10 December 2026

The target architecture is deliberately being delivered as connected vertical slices. A route or model is not counted complete unless it has a working authorization boundary and a usable workflow.

## Current implementation

Issue #2 adds a pull-request check that installs dependencies from the lockfile, runs ESLint, builds the application and runs HTTP checks against the production server. The repository currently contains JavaScript, with no standalone type-check script. The workflow invokes that script when one is added. The public smoke covers the landing page, demo and login. Signed-in persistence and role isolation require separate coverage.

| Area | State | Evidence |
| --- | --- | --- |
| Public product entry and interactive demo | Implemented | `/`, `/demo`, `DemoWorkspace`, local fixtures |
| Authenticated responsive shell | Implemented foundation | `AppShell`, grouped desktop navigation, mobile navigation, URL-driven work views. Signed-in viewport verification pending. |
| Retire OPS entry points | Implemented | Calendar and legacy task screens removed, legacy page redirects and API boundary in middleware. |
| Rexillar Personal | Implemented foundation | Owner-scoped private task creation, task status updates, and note creation. Signed-in persistence verification pending. |
| GitHub OAuth identity | Implemented, configuration-dependent | `/api/auth/github/start`, callback, session middleware |
| Workspace role bootstrap | Implemented | `WorkspaceMember`, `REXILLAR_ADMIN_EMAILS` |
| GitHub record cache | Implemented, token-dependent | sync and triage APIs, `GitHubRecord` |
| HQ overview, triage, release queues | Implemented | `/hq`, `/hq/triage`, `/hq/release` |
| Room-scoped Workstream | Implemented | `/team`, `/hq/room/[room]`, `TeamMessage.channel` |
| Organization project portfolio | Implemented foundation | `OrganizationProject`, `/api/hq/projects`, `/hq/projects` |
| Project workstation overview | Implemented foundation | `/hq/projects/[id]` |
| Internal project tasks | Implemented foundation | Project-scoped API, slide-over detail drawer, optimistic status/priority updates |
| Project Kanban board | Implemented foundation | `/hq/projects/[id]/board`, 6 status columns, optimistic status moves |
| Integration diagnostics | Implemented foundation | `/hq/diagnostics`, `/api/hq/integration/diagnostics`, public org repo discovery |
| Engineering decisions | Implemented foundation | `OrganizationDecision`, `/api/hq/decisions`, `/hq/decisions` |
| Cycles, milestones | Not yet implemented | Next vertical slices |
| GitHub App installation-token minting | Not yet implemented | Current code uses server token + public read fallback |
| Documents, inbox, releases, CI, incidents, analytics | Not yet implemented | Future slices |
| Automated test suite / ESLint configuration | Not yet implemented | Build is currently the validation gate |

## Delivered project workflow

1. A signed-in user opens **HQ → Projects**.
2. An `ADMIN` or `MAINTAINER` creates an internal organization project with an identifier and objective.
3. The API permits links only to repository names explicitly selected in `WorkspaceIntegration`.
4. The project appears in the portfolio and opens a project-scoped workspace.
5. The workspace exposes linked repositories and project metadata. Maintainers can create internal tasks. The task API supports status changes.

## Next slices, in order

1. Project activity and decision records: explicit internal context linked to projects and GitHub URLs.
2. Task edit and lifecycle controls, then an accessible board derived from actual task status.
3. Integration diagnostic screen: selected repositories, last successful sync, permissions/token error class, and recovery actions.
4. GitHub App installation-token implementation: replace the manually supplied token flow.
5. Release/review data: only after check and review data are actually synchronized.
- #9. The privacy page wraps long identifiers on narrow viewports.
- **Issue #13** — `/hq/docs` Markdown Viewer (`components/MarkdownViewer.jsx`, `app/hq/docs/page.js`): Completed (`MD Viewer` + `Split` preview with tables, fenced code blocks, task checklists, and safe link sanitization).
