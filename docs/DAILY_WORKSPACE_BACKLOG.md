# REXILLAR HQ daily workspace backlog

13 December 2026 · [Release implementation report](REXILLAR_HQ_ROUTING_CHAT_REPORT.md) · [Access audit](ACCESS_AUDIT.md)

## Release 1 blockers

Start with [#21](https://github.com/Rexillar/rexillar_hq/issues/21) to reconcile the missing project list. Keep [#14](https://github.com/Rexillar/rexillar_hq/issues/14) open for the existing account and repository access acceptance checks. Before changing admission in #22, decide the first-visit role and whether unauthenticated visitors may read public reviews. Until then, sign-in and current server permissions remain in effect.

## Implementation order

| Release | Priority | GitHub issue |
| --- | --- | --- |
| 1 | P0 | [#21 Restore missing projects and reconcile renamed GitHub repositories](https://github.com/Rexillar/rexillar_hq/issues/21) |
| 1 | P0 | [#22 Verify Rexillar membership at login and revoke removed members across sessions](https://github.com/Rexillar/rexillar_hq/issues/22) |
| 1 | P0 | [#23 Build an access-filtered Inbox with cross-device read state](https://github.com/Rexillar/rexillar_hq/issues/23) |
| 1 | P0 | [#24 Deliver chat updates within two seconds and retry without duplicate messages](https://github.com/Rexillar/rexillar_hq/issues/24) |
| 1 | P0 | [#25 Complete first-use guidance, Home priorities and daily navigation](https://github.com/Rexillar/rexillar_hq/issues/25) |
| 1 | P0 | [#26 Add welcome and announcement rooms with room-specific posting rules](https://github.com/Rexillar/rexillar_hq/issues/26) |
| 1 | P0 | [#27 Add opt-in web push, quiet hours and notification privacy controls](https://github.com/Rexillar/rexillar_hq/issues/27) |
| 2 | P1 | [#28 Manage project rooms, archived channels and message reactions](https://github.com/Rexillar/rexillar_hq/issues/28) |
| 2 | P1 | [#29 Support private direct and group messages for up to eight members](https://github.com/Rexillar/rexillar_hq/issues/29) |
| 2 | P1 | [#30 Search permitted messages, tasks and documents from the command palette](https://github.com/Rexillar/rexillar_hq/issues/30) |
| 3 | P1 | [#31 Group GitHub pull requests, pushes and failed checks in project discussions](https://github.com/Rexillar/rexillar_hq/issues/31) |
| 3 | P1 | [#32 Turn a discussion into a linked task or confirmed GitHub issue](https://github.com/Rexillar/rexillar_hq/issues/32) |
| 4 | P2 | [#33 Plan secure file sharing, saved messages, digest and Android delivery](https://github.com/Rexillar/rexillar_hq/issues/33) |

## Acceptance before rollout

- Verify access with two real accounts and a private repository, including revocation across open devices.
- Verify a mention opens the correct thread, a retried send appears once, and unread counts agree across devices.
- Check the main flows at 360 px and on desktop with keyboard navigation. Measure mobile Home load time on a representative network.
- Confirm retention, provider costs and file limits before enabling external delivery or uploads.

## Integrated work

[PR #20](https://github.com/Rexillar/rexillar_hq/pull/20) combines the eight-module navigation from #19, the Markdown viewer from #13 and the existing HQ release. The viewer test exercises the default rendered document, all five modes and unsafe link filtering. The previous release report predates this viewer integration.
