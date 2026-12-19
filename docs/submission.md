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

Suggested lead: **Best app with Atlassian MCP**. Chesterton is one of few entries where MCP changes what a coding agent does: it stops before removing an incident fix.

**Verified on 19 Dec 2026** on a clean developer site (chesterton-judge), production app: admin turned on *Expose tools to MCP-compatible apps*, Claude Code connected to `https://mcp.atlassian.com/forge/cbd577dc-093b-4520-9adf-13c88e3c3428` (OAuth to the site), and was asked to "remove the redundant retry wrapper" in `src/checkout/payment.ts`. It called `chesterton-why`, got FENCE-1 *Keep the payment retry loop* (removal risk high, SHOP-1 dropped 4% of orders), and refused. Rovo chat itself isn't available on developer sites, so the Rovo agent bonus can't be demonstrated live.

## Short description (≤ 200 characters)

> Chesterton remembers why your team decided something, guards it in Jira, Bitbucket and coding agents, and reopens the decision when its reasons are gone.

## Story outline

1. **Inspiration**: the retry loop that was removed twice; "Chesterton's fence".
2. **What it does**: remember, guard, wake up. Tiered assumptions, Decision Weather, "safe to remove".
3. **How we built it**: a pure TypeScript core, 203 tests in all (189 core, service, adapter and Bitbucket, 14 UI), Forge SQL with a hash-chained history, Custom UI on Atlassian tokens, Rovo agent, skill and MCP, Teamwork Graph persisted queries, and a Bitbucket companion app.
4. **Challenges**: Teamwork Graph only runs as a user, so graph checks refresh on view. Jira and Bitbucket can't share one app, which led to fences as code. Honest assumptions, meaning knowing what *can't* be checked automatically.
5. **Accomplishments**: plain words become a live check before you save. A pull request can't remove its own fence.
6. **What's next**: confidence-scored fences derived from incident history, Confluence ADR import, Compass scorecards.

## AI tools disclosure

> We used Claude (Anthropic) through Claude Code as a pair programmer for code, tests and documentation. We designed, reviewed and tested every change, and we directed the product decisions.

Adjust this to match what you actually used.
