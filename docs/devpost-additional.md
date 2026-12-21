# Devpost: additional info answers

Copies of what's entered in the Devpost "Additional info" step, kept here in case the form is lost.

- **Submitter type:** Individual · **Country:** Nigeria · **Province / Organization:** N/A
- **Started:** December 15, 2026 · **New or existing:** New
- **App ID:** `ari:cloud:ecosystem::app/cbd577dc-093b-4520-9adf-13c88e3c3428`
- **Category:** Apps for Software Teams · **Bonus prize:** Best app with Atlassian MCP
- **Installation link:** from Developer console → Distribution (sharing with anyone, Jira). Sharing details: company "Independent developer", support and policies on GitHub, stores personal data: Yes (account IDs)

## Testing instructions

1. Install Chesterton with the installation link above, on any Jira Cloud site where you're an admin (a free developer site works).
2. Open Apps → Chesterton. The first time, Jira asks you to Allow access so Chesterton can read and update work items as you; accept it once.
3. Click "Load the sample workspace" and pick a project (any software space). It adds four sample work items, labelled chesterton-demo, and five fences.
4. Follow the guided tour's three "Do it" buttons. Each makes a real change in Jira:
   - Propose something we already ruled out: Chesterton comments on "Move user sessions to MongoDB" within seconds.
   - Make an assumption stop being true: "REST for the mobile API" goes under review.
   - Let the reason go away: "Keep the 2am CSV export" becomes safe to remove.
5. Decision Weather updates as each step lands. Open any work item from the tour to see the Chesterton panel. "Start over" resets the demo for another run.

Optional, coding agents over MCP: an admin turns on "Expose tools to MCP-compatible apps" for Chesterton in Rovo MCP settings, then Claude Code or Cursor connects to the Atlassian MCP server (steps in docs/mcp.md). Ask the agent to "remove the redundant retry wrapper in src/checkout/payment.ts": it calls chesterton-why, gets the fence and its owner, and stops.

Optional, Bitbucket merge check: install the Bitbucket companion app on a workspace, enable custom merge checks, and commit .chesterton/fences.json (exported from Chesterton) to the repository. Steps in docs/bitbucket.md.

No credentials or external services are needed.

## How it meets the technology requirement

Chesterton is built entirely on Atlassian Forge and runs on Atlassian: Custom UI on Atlassian design tokens, Forge functions, Forge SQL for fences and their hash-chained history, and Forge triggers (work item events and a nightly scheduled check). It has no external egress.

- Jira: a global page (Decision Weather and the fence registry), a work item panel, and an admin page. Assumptions are written in plain words and checked live with JQL before you save and every night. When new work goes against a decision, Chesterton comments on the work item; when an incident closes with a linked fix, it drafts a fence for that fix.
- Rovo: a rovo:agent (Chesterton), seven rovo:action modules (why, check work, check diff, list fences, get fence and more), and a reusable rovo:skill that other agents can use.
- Atlassian MCP: rovo:mcp exposes the same actions to MCP clients such as Claude Code and Cursor, so a coding agent checks for a fence before it changes guarded code. Verified with a real Claude Code run against the production app.
- Bitbucket: a companion Forge app with a bitbucket:mergeCheck that reads .chesterton/fences.json from the target branch and fails a pull request that removes guarded code, with the reason and how to override it.

## Why this track

Chesterton is for the teams that build and run software. Its whole job is to give developers the context to ship with confidence: why a piece of code or a decision exists, before they change it. It warns on Jira work items, guards pull requests in Bitbucket, and answers coding agents, which are exactly the code review, deployment awareness and triage moments this track describes.

## Experience building with Forge

What worked well: the Forge CLI and environments made deploying to development and production quick, and Forge SQL gave us a real relational store with no infrastructure. Custom UI on Atlassian design tokens made the app look at home in Jira, light and dark. Rovo actions doubling as MCP tools was the highlight: we wrote the actions once, and both the Rovo agent and coding agents like Claude Code could use them.

What we struggled with: one Forge app can't span Jira and Bitbucket, so we built a companion Bitbucket app and moved fences into the repository as a file. Rovo chat isn't available on developer sites, so we couldn't demonstrate the Rovo agent live and had to show it through MCP instead. Testing on a clean site also surfaced things the local preview didn't, such as the work item panel sizing to its content.

What we'd improve: Rovo on developer sites for testing, a way for one app to cover Jira and Bitbucket together, and simpler setup for Teamwork Graph queries.

## AI tools

Claude Code (Anthropic's Claude) as a pair programmer for code, tests, documentation and the demo video, which was built in Remotion. ElevenLabs for the video voiceover. whisper.cpp, run locally, to time the voiceover against the scenes. We designed, reviewed and tested every change, and we directed the product decisions.

## Ratings

Skills: Somewhat · Use Forge again: Likely
