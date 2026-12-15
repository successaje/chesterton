# Coding agents (MCP)

Chesterton exposes its Rovo actions as MCP tools through the `rovo:mcp` module, so Claude Code, Cursor, Rovo Dev and other MCP clients can ask why code exists and check a diff before they change guarded code.

## Tools

| Tool | Use it to | Inputs |
|---|---|---|
| `chesterton-why` | Explain why a work item, file or piece of code exists | `subject` (work item key or path), `gitLog` (optional) |
| `chesterton-check-diff` | Check a diff against every guard. Says **STOP** when blocked | `diff`, `repository` (optional) |
| `chesterton-check-work` | Check a plan against decisions and rejected options | `title`, `description`, `project` |
| `chesterton-get-fence` | Read one fence | `key` |
| `chesterton-list-fences` | List fences, optionally by status | `status` |
| `chesterton-weather` | Today's digest | none |
| `chesterton-record-decision` | Record a decision with one assumption | `title`, `statement`, `rationale`, `rejected`, `assumption`, `issueKey` |

Every tool returns a plain-language `summary` first (agents reason better over prose) and structured data after it.

## Turn it on

1. **Admin:** in Atlassian Administration, open **Connected apps → Chesterton** and turn on **Expose tools via external MCP endpoint**. Select the tools to expose. It's off by default.
2. **Each developer:** add the server to your agent. The app id is the UUID at the end of `app.id` in `manifest.yml`, and **Chesterton settings → Coding agents** shows the full URL.

Claude Code:

```bash
claude mcp add --transport http chesterton https://mcp.atlassian.com/forge/<app-id>
```

Cursor, or any client that reads `mcpServers`:

```json
{
  "mcpServers": {
    "chesterton": { "type": "http", "url": "https://mcp.atlassian.com/forge/<app-id>" }
  }
}
```

The first call opens an Atlassian sign-in (OAuth 2.1). Tools run with that person's permissions.

## Teach the agent when to check

Tools alone aren't enough: the agent has to know *when* to call them. Copy [`skills/chesterton/SKILL.md`](../skills/chesterton/SKILL.md) into your agent's skills folder (for Claude Code: `.claude/skills/chesterton/SKILL.md` in the repository). It tells the agent to:

1. call `chesterton-why` before deleting code that looks redundant,
2. call `chesterton-check-diff` on every diff before presenting it, and stop if it is blocked,
3. call `chesterton-check-work` before planning a migration or adding a dependency.

Or add one line to `CLAUDE.md` / `AGENTS.md`:

```markdown
Before deleting or rewriting code, call `chesterton-check-diff` with the diff. If it says STOP, don't continue: show me the fence.
```

## Example

> **You:** Simplify `src/checkout/payment.ts`.
>
> **Agent:** *(drafts a change that removes `withRetry`, then calls `chesterton-check-diff`)*
>
> STOP: Removing "withRetry" in src/checkout/payment.ts breaks FENCE-1 "Keep the payment retry loop". Why the fence exists: INC-231, a single failed call to the payment provider dropped 4% of orders. I've left the retry in place and simplified the rest.
