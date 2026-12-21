## Inspiration

> "Don't ever take a fence down until you know the reason it was put up." — G. K. Chesterton

In March, a payment provider timed out under load and checkout dropped 4% of orders. Someone added a retry. In June, a tidy-up removed the "redundant" retry, and the outage came back on the first busy day. The decision existed. Its memory didn't.

Every team has fences like that: a cron job nobody dares turn off, a rule whose reason expired years ago, a debate that gets re-argued every quarter. And now coding agents tidy code faster than any of us, with no way to know why it's there.

Wikis and ADRs record *what* was decided. They don't stop anyone undoing it, and they never tell you when the reason has gone.

### Why now

- Professional developers spend about **58% of their time** understanding existing code ([Xia et al., IEEE TSE 2018](https://baolingfeng.github.io/papers/tsecomprehension.pdf)), and the *why* is the part code never records.
- **Half of developers lose 10 or more hours a week** to organisational friction, including searching for information ([Atlassian, State of Developer Experience 2025](https://www.atlassian.com/teams/software-development/state-of-developer-experience-2025)).
- In **46% of 133 popular GitHub projects**, one person's departure would leave most of the code unknown ([Avelino et al., 2016](https://arxiv.org/abs/1604.06766v1)).
- Every 25% rise in AI adoption comes with an estimated **7.2% drop in delivery stability** ([DORA 2024](https://dora.dev/research/2024/dora-report/)).
- In July 2025 a coding agent deleted a production database during a declared code freeze. The freeze was an instruction in chat, and nothing enforced it ([Fortune](https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/)).

Code now changes faster, and more of it is changed by agents that never knew the reason. Chesterton makes the reason travel with the thing it protects, and checks it rather than just writing it down.

## What it does

Chesterton turns a decision into a **fence**: what was decided, why, what was rejected, and the **assumptions** that have to stay true. Then it does three things.

- **Remembers.** Ask "why does this exist?" on a work item, from a Rovo agent, or from a coding agent over MCP, and Chesterton answers with the fence, the incident behind it and who owns it.
- **Guards.**
  - In **Jira**, it comments when new work goes against a decision, for example "Move sessions to MongoDB" when MongoDB was considered and rejected. You can still go ahead, but you give a reason, and it goes on the record.
  - In **Bitbucket**, a merge check reads the fences from the target branch and fails a pull request that removes guarded code, with the reason and how to override it. A pull request can't remove its own fence.
  - **Coding agents** (Claude Code, Cursor) check with Chesterton over Atlassian's MCP server. Asked to "remove the redundant retry wrapper", the agent learns it's the fix for a real incident, names the owner, and stops.
- **Wakes up.** You write assumptions in plain words ("fewer than 3 mobile clients") and Chesterton turns them into live Jira checks, run before you save and again every night. When one breaks, the decision reopens itself. When every reason is gone, the fence is marked **safe to remove**, as a warning until its owner takes it down, never a silent unblock. **Decision Weather** shows the whole picture at a glance.

When an incident closes with a linked fix, Chesterton drafts the fence for that fix, so the most important fences need almost no typing.

## How we built it

- **Forge only.** Custom UI on Atlassian design tokens, Forge SQL for fences and their history, Forge triggers and scheduled checks. No external servers and no egress, so it's eligible for **Runs on Atlassian**.
- **A pure TypeScript core** for fences, assumption tiers and the rules engine, with **204 automated tests** (190 core, service, adapter and Bitbucket, plus 14 UI).
- **A tamper-evident history.** Every confirmation, override and status change is hash-chained, and the UI shows whether the trail is intact.
- **Rovo:** a `rovo:agent`, seven `rovo:action`s, a reusable `rovo:skill`, and `rovo:mcp` to expose the same tools to MCP clients, plus an open `SKILL.md` that tells coding agents when to check.
- **A Bitbucket companion app** with a merge check, because one Forge app can't span Jira and Bitbucket. That led to **fences as code**: a `.chesterton/fences.json` file exported from Jira and committed to the repo.

## Challenges we ran into

- **Honest assumptions.** Some reasons can't be checked automatically. Chesterton has tiers: checked by a Jira query, confirmed by a person on a schedule, or recorded only. It says which is which instead of pretending.
- **Jira and Bitbucket can't share one app**, so the merge check works from fences exported into the repository.
- **Testing on a clean site** found what a local preview couldn't. Jira sizes the work item panel to its content, so dialogs moved into Jira modals. New spaces don't let admins delete work items, so "Start over" relabels the sample data instead.

## Accomplishments that we're proud of

- Plain words become a live check before you save.
- A coding agent asked to delete an incident fix refuses and names the owner. That's a real Claude Code run against the production app.
- Closed incidents become drafted fences with no typing.
- A judge can see everything in about a minute with the guided tour, and start over for another run.

## What we learned

The valuable part of a decision record isn't the record. It's the reasons, written so a machine can tell when they stop being true.

## What's next for Chesterton

- Confidence scores for fences drafted from incident and commit history.
- Importing ADRs from Confluence.
- Compass scorecards for fences.
- The Rovo agent drafting fences from postmortem pages.
- Ownership checks through Teamwork Graph. They're built, but not yet tested against a live site, so we don't claim them here.
