# Codegeist 2026 submission notes

Working notes for the Devpost form. The deadline is **22 December 2026, 12:00 PT**.

## Checklist (from the official rules)

- [ ] **Installation link** from Developer console → Distribution → Sharing, for the production deployment
- [ ] **Video** under 5 minutes, on YouTube ([demo-script.md](demo-script.md))
- [ ] **Install and configure instructions**: README and [install.md](install.md)
- [ ] **Category**: Software (teams that build and run software)
- [ ] **Bonus prize**: a submission can win at most one grand prize and **one** bonus prize. Chesterton qualifies for several. Pick the strongest to lead with (see below)
- [ ] **AI tools question**: disclose them (see below)
- [ ] Repository public, or shared with the judges, before the deadline

## Bonus prize fit

| Bonus | How Chesterton qualifies |
|---|---|
| Rovo agents | `rovo:agent` Chesterton, seven `action`s, and a reusable `rovo:skill` |
| Rovo MCP | `rovo:mcp` exposes the actions to Claude Code and Cursor, plus an open-source `skills/chesterton/SKILL.md` that tells agents when to check |
| Teamwork Graph | Assumptions checked against persisted Teamwork Graph queries (team owns component, person in team) |

Suggested lead: **Rovo MCP**. Chesterton is one of few entries where MCP changes what a coding agent does: it stops before removing an incident fix.

## Short description (≤ 200 characters)

> Chesterton remembers why your team decided something, guards it in Jira, Bitbucket and coding agents, and reopens the decision when its reasons are gone.

## Story outline

1. **Inspiration**: the retry loop that was removed twice; "Chesterton's fence".
2. **What it does**: remember, guard, wake up. Tiered assumptions, Decision Weather, "safe to remove".
3. **How we built it**: a pure TypeScript core with 146 tests, Forge SQL with a hash-chained history, Custom UI on Atlassian tokens, Rovo agent, skill and MCP, Teamwork Graph persisted queries, and a Bitbucket companion app.
4. **Challenges**: Teamwork Graph only runs as a user, so graph checks refresh on view. Jira and Bitbucket can't share one app, which led to fences as code. Honest assumptions, meaning knowing what *can't* be checked automatically.
5. **Accomplishments**: plain words become a live check before you save. A pull request can't remove its own fence.
6. **What's next**: confidence-scored fences derived from incident history, Confluence ADR import, Compass scorecards.

## AI tools disclosure

> We used Claude (Anthropic) through Claude Code as a pair programmer for code, tests and documentation. We designed, reviewed and tested every change, and we directed the product decisions.

Adjust this to match what you actually used.
