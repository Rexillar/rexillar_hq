# Legacy OPS to Rexillar HQ Migration Record

**Last updated:** 2026-12-10

---

## Disposition of Legacy OPS Modules

| Legacy Route | Disposition | Action Taken |
|---|---|---|
| `/college` | **Deprecate & Remove** | Page directory `app/college` deleted; `middleware.js` redirects `/college` to `/hq`. |
| `/gate` | **Deprecate & Remove** | Page directory `app/gate` deleted; `middleware.js` redirects `/gate` to `/hq`. |
| `/gsoc` (12 pages) | **Deprecate & Remove** | Page directory `app/gsoc` deleted; `middleware.js` redirects `/gsoc/*` to `/hq`. |
| `/life` | **Deprecate & Remove** | Page directory `app/life` deleted; `middleware.js` redirects `/life` to `/hq`. |
| `/books` | **Deprecate & Remove** | Page directory `app/books` deleted; `middleware.js` redirects `/books` to `/hq`. |
| `/calendar`, `/tasks` | **Removed** | Deleted in prior cleanup; `middleware.js` redirects to `/hq` and `/personal`. |
| `/personal` | **Retain & Isolate** | Retained as **Rexillar Personal** with owner-scoped `Task` and `PersonalNote` isolation. |

## Database Cleanup Protection
Legacy OPS records in MongoDB (`tasks`, `projects`, `calendarplans`, etc.) are never deleted automatically during app startup. Use `scripts/reset-rexillar-clean.mjs` (dry-run by default; `--apply` to execute).

## Verify the Rexillar HQ repository rename

1. Take a read-only snapshot of the integration selection, existing project IDs, and their repository links. Record the canonical GitHub owner, repository ID, name, and visibility.
2. Confirm that the old and current GitHub URLs resolve to Rexillar repository ID `1491127230` and that GitHub lists the current name as `rexillar_hq`. Stop if the old name now belongs to a different repository or GitHub cannot verify the identity.
3. With an owner account, open Projects and confirm that a row linked to the old name opens the same project ID and displays the current repository name. With a restricted account, confirm that a project linked to any unreadable repository stays hidden.
4. During a provider outage, confirm that the portfolio reports the verification problem and continues to show eligible unlinked projects. Repeat the owner check after recovery and compare the project IDs against the snapshot.

The read-time alias leaves stored selections and links in place. To roll it back, revert the alias in the application and compare the same records against the snapshot. No database rollback is required for the read-time alias.
