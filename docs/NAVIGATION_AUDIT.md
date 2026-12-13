# HQ navigation audit · issue 19

## Findings

On main at dd0b939 the sidebar, mobile tabs and command palette maintained separate destination lists. The workspace switcher and public repository header offered additional paths between the same screens. The shell reserved 232px or 60px, while mobile used a bottom bar and a More sheet. The old SVG favicon loaded a separate PNG. Repository selectors initialized from a hard-coded default even when a URL identified another repository.

## Destination map

The top level now has eight entries. The links below use the original Next.js pages, so back, forward, bookmarks and opening a new tab keep their usual behavior.

| Module | Main routes and contextual destinations |
| --- | --- |
| Home | /hq |
| My Work | /rexillar?view=mywork, /personal, /rexillar?view=team |
| Projects | /hq/projects, /hq/projects/[id], its board, /rexillar?view=issues, /hq/triage, /hq/release, /hq/delivery |
| Code | /rexillar, /hq/git, /hq/architecture, /rexillar/history/[repo], public Git history, branches, architecture, issues, pull requests and releases |
| Knowledge | /hq/knowledge, /hq/docs, /hq/decisions, public documentation |
| Intelligence | /hq/planner, /hq/impact |
| Community | /hq/members, /team, triage, release, contributor and maintainer rooms, public contributors |
| Settings | /account and /hq/diagnostics |

Public views retain /explore/[section]?repo=... links. Repository pages accept the repo query and selectors update it without creating a history entry per change. Repository context is independent of access. Only the existing API checks grant repository access or allow changes. The navigation consumes admission and a management flag for presentation. Diagnostics and the maintainers room require management access.

## Interaction and review

- Ctrl+B or Command+B toggles the persisted 224px / 56px rail outside text editors. On phones it toggles the drawer.
- Ctrl+K or Command+K opens search. Escape dismisses the modal. Navigation uses standard links with aria-current and keyboard-visible focus.
- The shell owns one vertical content scroller. Contextual links scroll horizontally on small screens. Long menus, editors, file lists and modal panels keep their own constrained scrolling where needed.
- The existing R monogram supplies the collapsed mark and favicon. No extra package is required.

## Release boundary

The separately deployed mobile build includes /hq/home and /hq/room/reviews, which are absent from this main revision. Keep Today under Home and Review chat under Community when combining those changes. Do not deploy main over that release until the mobile changes are included. The public landing, login, demo and policy routes remain outside the workspace shell.
