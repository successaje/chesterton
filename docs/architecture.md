# Architecture

Chesterton is two Forge apps that share one pure TypeScript core.

```mermaid
flowchart TB
  subgraph Jira["Chesterton for Jira (main app)"]
    UI[Custom UI<br/>issue panel · home · settings] -->|invoke| R[Resolvers]
    RV[Rovo agent · skill · MCP] --> A[Actions]
    T[Triggers<br/>issue created/updated · install] --> TR[Trigger handlers]
    N[Nightly scheduledTrigger] --> TR
    R & A & TR --> S[FenceService]
    S --> CORE[(src/core<br/>pure logic)]
    S --> REPO[SqlFenceRepository<br/>Forge SQL]
    S --> F[Facts<br/>Jira REST · Teamwork Graph]
    R --> KVS[Settings<br/>Forge KVS]
  end
  subgraph BB["Chesterton for Bitbucket (companion)"]
    MC[bitbucket:mergeCheck] --> RC[runMergeCheck]
    RC --> CORE
  end
  S -. export .-> FILE[.chesterton/fences.json<br/>in the repository]
  FILE --> RC
```

## Layers

| Layer | Path | Depends on | Notes |
|---|---|---|---|
| Core | `src/core` | nothing (only `picomatch`) | Every rule that decides anything. Fully unit tested. |
| Service | `src/app/service.ts` | core, a `FenceRepository`, a `FactProvider` | Use cases: create, update, confirm, evaluate, check work, check diff, explain, weather, export. |
| Storage | `src/storage` | `@forge/sql` | In-memory repository for tests, SQL repository in production. |
| Adapters | `src/adapters` | `@forge/api` | Jira REST facts and Teamwork Graph queries. |
| Forge | `src/forge`, `src/index.ts` | everything above | Thin handlers: resolvers, triggers, Rovo actions. |
| UI | `static/app` | `@forge/bridge`, React | Talks to resolvers only. A mock backend that runs the real core powers local preview. |

## The fence lifecycle

```mermaid
stateDiagram-v2
  [*] --> standing: put up
  standing --> under_review: a condition breaks
  standing --> safe_to_remove: every reason is gone
  under_review --> standing: condition holds again or re-confirmed
  under_review --> safe_to_remove: every reason is gone
  safe_to_remove --> standing: a reason returns
  standing --> superseded: replaced by a newer fence
  under_review --> superseded
  safe_to_remove --> retired: taken down, with a reason
  standing --> retired
  under_review --> retired
  superseded --> [*]
  retired --> [*]
```

`decideStatus` (in `src/core/status.ts`) is the single source of truth:

1. Terminal statuses (`superseded`, `retired`) never change automatically.
2. If the fence has reasons and **every** reason is broken → `safe_to_remove`.
3. Otherwise, if **any** condition is broken → `under_review`.
4. Otherwise → `standing`.
5. `unknown` (a check could not run) and `due` (a confirmation is overdue) never change the status. They appear as "attention" items in Decision Weather.

## When checks run

| Trigger | What runs | As whom |
|---|---|---|
| Nightly `scheduledTrigger` | Every live fence | The app. Graph checks keep their last result (`keepGraph`). |
| Work item created or updated | Fences that watch that work item, or count work items | The app |
| Someone opens a fence or the issue panel | That fence, including Teamwork Graph checks | The viewing user |
| Someone confirms an assumption | That fence, keeping automatic results | The user |

The Teamwork Graph API only runs as a user, which is why graph checks refresh when a person looks at the fence rather than overnight. The nightly job keeps the last graph result instead of marking it unknown.

## Storage

Forge SQL (MySQL-compatible). Migrations run on install, on upgrade, and before first use in each warm invocation (`ensureMigrated`).

| Table | Purpose |
|---|---|
| `fences` | One row per fence: key, status and the full document as JSON |
| `fence_events` | Append-only, hash-chained history (`prev_hash`, `hash`, per-fence `seq`) |
| `counters` | `FENCE-n` key allocation with optimistic concurrency |

Settings live in Forge KVS (`settings:v1`).

### Tamper-evident history

Each event's hash is `sha256(prevHash + canonicalJson(event))`. `verifyChain` recomputes the chain and the UI shows "Tamper-evident trail intact" or the first broken event. This is not a security boundary (an admin with database access could rewrite the whole chain), but accidental or partial edits are detectable.

## Contradiction matching

`findContradictions` (in `src/core/matcher.ts`) scores new work against live fences:

- Mentioning a **rejected alternative** ("MongoDB") is the strongest signal: a score of at least 0.6.
- Otherwise, IDF-weighted overlap of distinctive terms, with light stemming, and at least two shared terms.
- Fences scoped to other projects, components or labels are skipped.

The issue panel shows every match. Comments are only posted above the admin's threshold, 60% by default, so that the bot doesn't nag.

## Why two apps

Forge apps cannot hold Jira (site) scopes and Bitbucket (workspace) scopes at once, and a Forge function can't call another product's API. The Bitbucket merge check is therefore a small companion app that reads **fences as code**: `.chesterton/fences.json`, exported from Jira. This has a useful side effect: the reason for a guard is versioned with the code it protects.

## Error handling

- Checks never throw. Failures become `unknown` with "Could not check: …".
- Resolvers return `{ ok, data } | { ok: false, error: { kind, message, fields } }`, so forms can show field-level messages.
- The merge check fails closed on a corrupt fences file and passes quietly when the repository has none.
