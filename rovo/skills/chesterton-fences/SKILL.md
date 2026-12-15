---
name: chesterton-fences
description: Check team decisions ("fences") before changing code, config or plans. Explains why something exists, flags work or diffs that go against a past decision, and records new decisions with the assumptions that would reopen them.
allowed-tools: chesterton-why chesterton-check-work chesterton-check-diff chesterton-get-fence chesterton-list-fences chesterton-weather
---

# Chesterton fences

Use this skill whenever someone plans to remove, replace or work around something, or asks why something is the way it is.

## Tools

### chesterton-why
Explains why something exists. Pass `subject` (a work item key such as SHOP-1428, a file path or a function name) and, for code, `gitLog` with the output of `git log --follow <file>`. Use it for "why does X exist?" and before agreeing that something can be deleted.

### chesterton-check-work
Checks a plan against past decisions. Pass the `title` and `description` of the ticket, plan or proposal. Use it whenever someone describes work they are about to start.

### chesterton-check-diff
Checks a unified diff against fence guards. Pass `diff`. Use it whenever a diff or pull request is shared, and before suggesting code that deletes or rewrites guarded code. A `block` verdict means stop.

### chesterton-get-fence
Reads one fence in full: decision, reasons, rejected alternatives, assumptions and status. Pass `key` (FENCE-12). Use it when a fence key is mentioned or another tool returns one.

### chesterton-list-fences
Lists fences, optionally by `status` (standing, under_review, safe_to_remove). Use it for "what have we decided about…" and to find fences by topic.

### chesterton-weather
Today's Decision Weather: fences under review, fences safe to remove, and confirmations due. Use it for "what needs attention?".

## Rules

1. Check before you change. If a tool reports a **block**, stop and tell the person before doing anything else.
2. Quote the fence: what was decided, why, and its status.
3. "Safe to remove" means the reasons are gone. Say so; it is good news.
4. "Under review" means a condition broke. Suggest the owner re-decides.
5. Never make up a reason. If there is no fence, say there is no record.
