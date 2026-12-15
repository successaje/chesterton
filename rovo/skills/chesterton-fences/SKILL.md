---
name: chesterton-fences
description: Check team decisions ("fences") before changing code, config or plans. Explains why something exists, flags work or diffs that go against a past decision, and records new decisions with the assumptions that would reopen them.
allowed-tools: chesterton-why chesterton-check-work chesterton-check-diff chesterton-get-fence chesterton-list-fences chesterton-weather
---

# Chesterton fences

Use this skill whenever someone plans to remove, replace or work around something, or asks why something is the way it is.

## When to use which tool

| Situation | Tool |
|---|---|
| "Why does X exist?", "Can I delete this?" | `chesterton-why` with the work item key, or a file path plus its `git log` |
| A plan, ticket or proposal is described | `chesterton-check-work` with its title and description |
| A diff or pull request is shared | `chesterton-check-diff` with the unified diff |
| A fence key is mentioned (FENCE-12) | `chesterton-get-fence` |
| "What needs attention?" | `chesterton-weather` |

## Rules

1. Check before you change. If a tool reports a **block**, stop and tell the person before doing anything else.
2. Quote the fence: what was decided, why, and its status.
3. "Safe to remove" means the reasons are gone. Say so; it is good news.
4. "Under review" means a condition broke. Suggest the owner re-decides.
5. Never make up a reason. If there is no fence, say there is no record.
