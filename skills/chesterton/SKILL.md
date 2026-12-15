---
name: chesterton
description: Before removing, rewriting or "simplifying" code, config or infrastructure, check whether a team decision (a Chesterton fence) protects it. Use when deleting code that looks unused or redundant, replacing a dependency, changing retry/timeout/limit logic, or when the user asks why something exists.
---

# Chesterton fences for coding agents

Teams record decisions in Chesterton as **fences**: what was decided, why, which options were rejected, and guards on the code that protects them. This skill tells you when to check before you change something.

Chesterton's tools come from its MCP server (`https://mcp.atlassian.com/forge/<app-id>`). The tool names start with `chesterton-`.

## Before you change code

1. **Before deleting or rewriting code that looks redundant**, run `git log --format='%h%x09%as%x09%s' -- <file>` and call `chesterton-why` with the file path as `subject` and that output as `gitLog`. If the answer names an incident or a fence, tell the user before you go on.
2. **After you have a diff, before you present or commit it**, call `chesterton-check-diff` with the unified diff (`git diff`) and the repository name.
   - If it says **STOP** or the change is **blocked**: do not continue. Show the user the fence, the reason, and who owns it. Suggest asking the owner, or recording an override with a reason.
   - If it **warns**: mention the fence and its reason in your summary.
   - If a fence is **safe to remove**: say so. The change is welcome.
3. **When planning a larger change** (a migration, a new dependency, a new service), call `chesterton-check-work` with a one-line title and a short description. Rejected alternatives show up here.

## When the user asks why

Call `chesterton-why`. Quote the fence key (`FENCE-12`) and work item keys (`SHOP-88`) so they can follow the links. Never invent a reason. If Chesterton has no record, say so and offer to record one with `chesterton-record-decision` (confirm the details with the user first).

## Tone

The people who put the fence up had reasons. Explain them respectfully, even when the fence should come down.
