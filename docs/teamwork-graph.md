# Teamwork Graph checks

Some assumptions are about how the organisation is structured: "Team Payments owns checkout-service", or "Priya is still in the Platform team". Chesterton checks these against the Atlassian **Teamwork Graph**.

## What is supported

| Query | Assumption | Scopes |
|---|---|---|
| `team_owns_component` | A team still owns a Compass component | `read:graph:team:atlassian`, `read:graph:component:compass` |
| `user_in_team` | A person is still a member of a team | `read:graph:user:atlassian`, `read:graph:team:atlassian` |

The queries are defined in [`src/graph/queries.ts`](../src/graph/queries.ts). Each one returns one row per match and never an aggregate (`collect()` always returns exactly one row, even when nothing matched), so the check counts rows.

## Two platform rules that shape the design

1. **No raw Cypher at runtime.** New Forge apps must use *persisted queries*. Each query is registered once and called by its key.
2. **Teamwork Graph runs as a user.** Triggers and scheduled jobs run as the app and can't call it. Chesterton therefore refreshes graph checks whenever someone opens the fence or the issue panel, and the nightly job keeps the last result instead of marking it unknown.

## Set up

1. Deploy the app once so it has an id (`npx forge register`, then `npx forge deploy`).
2. Create an [Atlassian API token](https://id.atlassian.com/manage-profile/security/api-tokens) for your own account. Keep it in your shell, never in a file.
3. Register the queries:

   ```bash
   ATLASSIAN_SITE=your-site.atlassian.net \
   ATLASSIAN_EMAIL=you@example.com \
   ATLASSIAN_API_TOKEN=... \
   npm run graph:register
   ```

   Use `npm run graph:register -- --dry-run` to see what would be sent.
4. The script prints the next two commands:

   ```bash
   npx forge variables set CHESTERTON_TWG_QUERIES '{"team_owns_component":"…","user_in_team":"…"}'
   npx forge deploy
   ```

Until the queries are registered, graph checks show *Could not check: query is not registered yet* and never change a fence's status.

## Caveats

- If a user lacks a scope or can't see an object, the graph returns empty results rather than an error. So Chesterton only accepts an **empty** answer from the fence's owner. For anyone else, an empty answer shows as *Could not check* and the last result stands. A viewer who can't see a team can never reopen a fence for everyone.
- The registration endpoint and the node property names (`displayName`, `name`) follow the current Teamwork Graph documentation. Check them with `--dry-run` and a first registration on a test site.
