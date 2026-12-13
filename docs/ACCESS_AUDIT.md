# REXILLAR HQ access audit

13 December 2026

## Why a successful sync could produce an empty queue

1. Sync could discover repositories when the integration had no selection. The read path required an installation, an explicit selection and a verified collaborator identity even for public data. That made the read scope empty for some otherwise admitted users.
2. Triage defaulted to issues. Pull requests counted by sync could disappear from the combined list.
3. The Git, architecture, delivery, impact and documentation screens picked a global default before checking the current account. An inaccessible first entry could block the whole screen.
4. The toast counted saved records across the sync. The empty state recommended a privileged action to read-only users.

## Expected behavior for admitted accounts

| Workspace role | Read visible work | Participate in review chat and update own task status | Sync GitHub | Manage roles |
| --- | --- | --- | --- | --- |
| Member (viewer) | Yes | No | No | No |
| Contributor | Yes | Yes | No | No |
| Maintainer | Yes | Yes | Yes | No |
| Owner | Yes | Yes | Yes | Yes |

Owner is the display name of ADMIN. Member (viewer) uses VIEWER. Existing Mentor assignments keep their previous permissions. No role migration or automatic promotion was performed. Pending users retain the public workspace path. Revoked membership does not grant internal access.

## Repository boundary

The server verifies public visibility and organization ownership from GitHub. A nonempty repository selection limits the list. Without a selection the read scope is public repositories only. Private repositories require selection, an installation and a matching GitHub account ID with repository permission, including for owners. External writes retain their existing authorization. An explicit denied deep link never falls back to another repository.

The Issues & PRs view includes both kinds. My Work is filtered by assignment and review requests. Team Today is filtered for triage. The refresh confirmation reports visible open items. GitHub workload counts on the members page use readable repositories only.

## Evidence and limits

Automated route tests use mock GitHub and database responses. Browser tests use locally signed sessions and sample data. Four rows represent the reported case, not a measurement of the current organization. GitHub rate-limited the independent public API request. Real member-specific private permissions and production row counts require an authenticated session for that member.
