# Rexillar review chat · 13 December 2026

## Use one discussion per change

Sign in with GitHub. In Review chat, describe the decision you need and paste a Rexillar commit URL or type repo@sha in the attachment field. Use 7–40 hexadecimal characters for the SHA. Issue and pull request URLs also work. Choose Discuss to keep follow-ups out of the main feed. Use GitHub for formal approval and merge decisions.

## What changed

| Before | Current behavior |
| --- | --- |
| The chat API required admission for every room. | /hq/room/reviews permits signed-in participants without admission. Viewers can read. Revoked users are denied. Existing internal channels stay separate. |
| A new workspace could grant its first login admin access. | Ordinary users remain pending for internal access. Configure an administrator explicitly or use an eligible verified GitHub org admin. Existing roles are preserved. |
| Organization and repository selection could both change. | HQ uses Rexillar. Maintainers can select repositories under Account. If an old integration uses another owner, reselect repositories before sync. |
| Messages competed for space in one feed. | A root message owns a single level of replies. Desktop displays a side thread. Narrow screens open one pane at a time. Each feed shows the latest 100 entries. |
| No per-user send controls in the message route. | MongoDB enforces a four-second cooldown and suppresses identical posts by the same user in the same discussion for 60 seconds. |

## Cost and privacy

The existing GitHub REST client checks repository visibility before requesting commit details. A public commit preview uses up to two REST calls per send, plus any token setup. The snapshot stores the subject, additions, deletions and up to three paths ranked by changed lines among returned files. Missing credentials, API limits or lookup failures can leave a plain link. No paid model or automated review verdict is involved.

The reviews feed refreshes from MongoDB every 20 seconds while visible. An open thread adds a second request. There is no GitHub polling for public discussion. Internal room membership resolution can still query GitHub. Prefer a GitHub App installation for a shared service. See [GitHub REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

Treat reviews as visible to every signed-in account. Links and text are user supplied. A preview saved while a repository is public persists if it later becomes private. Never paste private material. Existing public snapshots would need manual removal. Throttling cannot prevent coordinated abuse across accounts.

## Before wider rollout

Verify sign-in with a regular account and an admitted member, then test an actual public commit, a reply, denied private access, duplicate posting and narrow-screen navigation. Confirm MongoDB TTL indexes exist for ChatThrottle. Check whether any prior first-login admin needs manual role review. Prioritize reporting and moderator removal before inviting an unrestricted audience.
