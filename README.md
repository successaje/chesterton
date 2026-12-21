<p align="center">
  <img src="static/app/public/fence.svg" width="72" alt="Chesterton logo: three fence pickets" />
</p>

<h1 align="center">Chesterton</h1>

<p align="center">
  <strong>Every fence has a reason.</strong><br />
  Chesterton remembers why your team decided something, guards it in Jira, Bitbucket and coding agents,<br />
  and tells you when the reason is gone and the fence can come down.
</p>

<p align="center">
  <a href="https://youtu.be/VRtxQpvlTAA"><strong>▶ Watch the 2:41 demo</strong></a>
</p>

<p align="center">
  <a href="#why-this-matters-now">Why now</a> ·
  <a href="#one-fence-start-to-finish">One fence, start to finish</a> ·
  <a href="#install">Install</a> ·
  <a href="#try-it-in-one-minute">Try it</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/demo-script.md">Demo script</a>
</p>

<p align="center">
  <img alt="Built on Atlassian Forge" src="https://img.shields.io/badge/Forge-Runs_on_Atlassian-0052CC" />
  <img alt="Rovo agent, skill and MCP" src="https://img.shields.io/badge/Rovo-agent_·_skill_·_MCP-6554C0" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-204_passing-1F845A" />
  <img alt="Codegeist 2026" src="https://img.shields.io/badge/Codegeist-2026-C8792C" />
</p>

![Decision Weather: two decisions to revisit, one fence safe to remove](docs/images/weather-light.jpg)

> "Don't ever take a fence down until you know the reason it was put up."
> — G. K. Chesterton

---

## The problem, in five stories you have probably lived

**The retry loop.** In March a payment provider timed out under load and checkout dropped 4% of orders. Someone added a retry with backoff. In June a new engineer, tidying the code, removed the "pointless" loop. The incident happened again on the first busy day.

**The 2am cron job.** A server runs one cron job: a nightly CSV export. Nobody knows who reads it, so nobody dares turn it off. It has cost money for three years. Finance moved to the API eighteen months ago.

**The GraphQL debate.** Every quarter someone proposes GraphQL for the mobile API, and every quarter the same people spend an hour explaining why not. The reason was "only two mobile clients". There are now four. Nobody noticed that the original reason no longer applies.

**The refund rule.** After a fraud spike, refunds over $500 needed a second approver. The fraud stopped long ago. The rule still slows support down every day, and the person who wrote it has left.

**The coding agent.** You ask an AI agent to "simplify the checkout module". It does a good job and removes the retry loop. It had no way to know.

Each story is a **decision without its memory**. Wikis and ADRs record *what* was decided. They don't stop anyone from undoing it, and they never tell you when the reason has expired.

## Why this matters now

The cost of forgotten reasons isn't new. What's new is how fast code now changes, and who is changing it.

- **Understanding code is most of the job.** A field study of 78 professional developers found they spent about **58% of their time** working out what existing code does ([Xia et al., IEEE TSE 2018](https://baolingfeng.github.io/papers/tsecomprehension.pdf)). The *why* is the hardest part, because the code itself never records it.
- **Teams lose that time looking for answers.** Atlassian's own [State of Developer Experience 2025](https://www.atlassian.com/teams/software-development/state-of-developer-experience-2025) found that **half of developers lose 10 or more hours a week** to organisational friction, and names searching for information as one of the causes.
- **The reason often lives in one person's head.** Of 133 popular GitHub projects, **46% had a "truck factor" of one**: a single person whose departure would leave most of the code unknown ([Avelino et al., 2016](https://arxiv.org/abs/1604.06766v1)).
- **AI speeds up change, and stability pays for it.** Google's [DORA 2024 report](https://dora.dev/research/2024/dora-report/) estimates that every 25% rise in AI adoption comes with a **7.2% drop in delivery stability**. GitClear's analysis of 211 million changed lines found refactored ("moved") code fell from about 25% of changes in 2021 to under 10% in 2024, while copy-pasted code rose ([GitClear 2025](https://www.gitclear.com/ai_assistant_code_quality_2025_research)).
- **Writing a rule down isn't the same as enforcing it.** In July 2025 a coding agent deleted a company's production database during a declared code freeze. The freeze was an instruction in chat, and nothing enforced it ([Fortune](https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/)).

Chesterton's answer is to make the reason **travel with the thing it protects**: on the Jira work item, in the pull request check, and in the agent's tool call. It's checked, not just written down.

## One fence, start to finish

Here is the retry-loop story with Chesterton in place. The dates are made up; every step is a real feature, and most are shown in the [demo](https://youtu.be/VRtxQpvlTAA).

| When | What happens | Where |
|---|---|---|
| **March 4** | Incident INC-231 closes with a linked fix, "Add retry with backoff". Chesterton drafts a fence: the fix, the incident, and a reason about the root cause, *"PAY-88, the provider's timeout bug, is not fixed yet"*. Priya reviews it and puts it up. | Work item panel |
| **June 11** | A clean-up pull request deletes `withRetry` from `payment.ts`. The merge check fails with the reason and the owner's name. The engineer reads it and keeps the loop. | Bitbucket |
| **June 12** | Someone asks a coding agent to "simplify the checkout module". Before the change, the agent calls `check-diff`, learns the loop is an incident fix, and stops to ask. | MCP |
| **Every night** | Chesterton checks whether PAY-88 is still open. It is, so the fence keeps standing. Nobody has to remember. | Nightly re-check |
| **November 2** | The provider ships the fix and PAY-88 is closed. That night the fence turns **safe to remove**, and it tops the Decision Weather digest the next morning. | Decision Weather |
| **November 3** | The team deletes the retry loop on purpose. The fence is retired, with the reason on record. The history keeps all of it, hash-chained. | Fence history |

The same retry loop was guarded when it mattered and released when it didn't, and nobody had to remember either moment.

## Who it's for

| You are… | Chesterton gives you |
|---|---|
| **An engineering manager or tech lead** | Fewer repeat debates. A rejected option comes with its earlier reasoning attached, and decisions reopen when their conditions change, not when someone gets frustrated. |
| **On call, or in SRE** | Incident fixes that can't be quietly tidied away, and a fence drafted automatically when an incident closes. |
| **New to the team** | "Why is this like this?" answered with the decision, the incident and the owner, instead of folklore. |
| **A platform or FinOps team** | A list of things that are *safe to remove*, with evidence, so clean-ups stop being guesswork. |
| **Using coding agents** | A guard the agent can actually check before it changes protected code, over MCP. |

## What Chesterton does

Chesterton turns a decision into a **fence**: what was decided, why, what was rejected, and the **assumptions** that must stay true. Then it does three things:

| | |
|---|---|
| 🧠 **Remembers** | Ask "why does this exist?" on a work item, in Rovo, or from a coding agent. Chesterton answers with the fence, the incident behind it, and the history of the code. |
| 🛡️ **Guards** | It comments when new work goes against a decision (for example "Move sessions to MongoDB" when MongoDB was rejected). It blocks Bitbucket pull requests that remove guarded code. It tells coding agents to stop before they change it. |
| ⏰ **Wakes up** | Every night, and on every related Jira change, it re-checks each assumption. A broken condition sends the fence **under review**. When every reason is gone, the fence becomes **safe to remove**: good news, and a signal to clean up. |

The last part is what other decision tools don't do. Decisions in Chesterton reopen themselves.

## See it

| Decision Weather, the daily digest | The fence registry |
|---|---|
| ![Weather in dark mode](docs/images/weather-dark.jpg) | ![Fence registry](docs/images/registry-light.jpg) |
| **Plain words become a live check** | **A fence whose reason is gone** |
| ![Assumption compiler](docs/images/compiler-light.jpg) | ![Safe to remove](docs/images/safe-to-remove-dark.jpg) |

On every Jira work item, the Chesterton panel warns before work starts:

<img src="docs/images/issue-panel.jpg" width="420" alt="Issue panel: this may go against FENCE-2, MongoDB was considered and rejected" />

## How it works

```mermaid
flowchart LR
    subgraph Record
      A[Incident, ADR or<br/>architecture call] --> F[Fence<br/>decision · why · rejected options]
      F --> S1[Assumptions<br/>reasons and conditions]
    end
    subgraph Watch["Watch: nightly and on Jira events"]
      S1 --> C{Checks}
      C -->|auto| J[Jira JQL counts,<br/>work item status, dates,<br/>people still active]
      C -->|optional, as the viewer| G[Teamwork Graph, once set up:<br/>team still owns component]
      C -->|person| P[Confirm every N days]
    end
    subgraph Act
      C --> ST[Standing]
      C --> UR[Under review]
      C --> SR[Safe to remove]
      F --> GU[Guards]
      GU --> BB[Bitbucket merge check]
      GU --> MCP[Coding agents over MCP]
      F --> CM[Comments on<br/>contradicting work]
    end
```

### Assumptions, honestly tiered

Not everything can be checked by a machine, and Chesterton says so instead of pretending:

| Tier | Example | How it is checked |
|---|---|---|
| 🟢 **Checked automatically** | "Fewer than 3 mobile clients", "PAY-88, the provider's timeout bug, is not fixed yet", "Until 2027-03-31", "Lee still owns refunds" | JQL counts, work item status, dates, or user status |
| 🟡 **Needs a data source** | "Refund fraud is above 0.5% of volume" | A person confirms on a cadence until a source is connected. Chesterton suggests a measurable stand-in where it can |
| ⚪ **Confirmed by a person** | "The platform team has capacity", "Team Payments owns checkout-service" | The person you name is asked every N days, in the Decision Weather digest |

Ownership assumptions such as "Team Payments owns checkout-service" can also be checked against the Teamwork Graph, once an admin registers Chesterton's two queries ([docs/teamwork-graph.md](docs/teamwork-graph.md)). This is optional and hasn't been tested against a live site yet; without it, a person confirms them.

Type the assumption in plain words and the **assumption compiler** turns it into a check, showing the result *right now* before you save. See [docs/assumptions.md](docs/assumptions.md).

### Reasons and conditions

Each assumption has a role:

- A **reason** is why the fence exists: the root cause, not the ticket ("PAY-88, the provider's timeout bug, is not fixed yet"). An incident closes in days; the cause it uncovered can last for years. When *every* reason is gone, the fence is **safe to remove**.
- A **condition** must stay true for the decision to hold ("fewer than 3 mobile clients"). When *any* condition breaks, the decision goes **under review**.

A check that can't run, or a confirmation that is overdue, never changes a status. It shows up in the digest as something to look at. Chesterton fails loud, never silent.

## Where Chesterton shows up

| Surface | What it does | Forge module |
|---|---|---|
| **Work item panel** | Shows fences guarding this work item and warns when it goes against one. Record a decision in place. Go ahead anyway, with a reason that is logged. On a closed incident with a linked fix, offers a drafted fence for the fix | `jira:issuePanel` |
| **Chesterton home** | Decision Weather digest, the fence registry, search, and a three-step fence wizard | `jira:globalPage` |
| **Comments** | Posts on new work that contradicts a fence, on linked work items when a fence wakes up, and once on an incident that closes with a fix but no fence | `trigger` |
| **Nightly re-check** | Re-evaluates every assumption. A status change is announced and recorded | `scheduledTrigger` |
| **Rovo agent** | "Why does this exist?", "Does my plan go against anything?", "Record the decision we just made" | `rovo:agent`, `action` |
| **Rovo skill** | Lets *any* Rovo agent check fences before it suggests a change | `rovo:skill` |
| **MCP** | Gives Claude Code, Cursor and other agents `why` and `check-diff` tools | `rovo:mcp` |
| **Bitbucket** | A merge check blocks or warns on pull requests that touch guarded code | companion app, `bitbucket:mergeCheck` |
| **Settings** | Comment behaviour, demo data, fences-as-code export, agent setup | `jira:adminPage` |

Everything runs on Atlassian: Forge functions, Forge SQL and Forge KVS. Chesterton sends no data to servers outside Atlassian.

## Install

> You need an Atlassian Cloud site where you can install apps (a free [developer site](https://go.atlassian.com/cloud-dev) works) and Node.js 22.23+ or 24.22+.

**Judges and testers:** use the installation link on the Devpost page. It installs the deployed app onto your site in two clicks. Then open **Apps → Chesterton** and follow the guided tour: see [Try it in one minute](#try-it-in-one-minute).

**From source:**

```bash
git clone https://github.com/successaje/chesterton.git
cd chesterton
npm install
npm --prefix static/app install
npm --prefix static/app run build
```

```bash
npx forge login          # your Atlassian account and API token
npx forge register       # creates your own app id in manifest.yml
npx forge deploy -e development
npx forge install --product jira --site your-site.atlassian.net
```

Then, in Jira:

1. Open any work item and add the **Chesterton** panel from the apps button in its toolbar. It stays on for that work item.
2. Open **Apps → Chesterton** for the home page and Decision Weather.
3. Admins: **Settings → Apps → Chesterton settings** for comment behaviour and demo data.

Optional extras:

| Extra | Steps | Docs |
|---|---|---|
| **Coding agents (MCP)** | An admin turns on external access for Chesterton in Rovo MCP settings, then you point your agent at the Atlassian MCP server | [docs/mcp.md](docs/mcp.md) |
| **Bitbucket merge check** | Deploy `apps/bitbucket`, enable custom merge checks for the workspace, commit `.chesterton/fences.json` | [docs/bitbucket.md](docs/bitbucket.md) |
| **Teamwork Graph checks** | Register the persisted queries and set one variable | [docs/teamwork-graph.md](docs/teamwork-graph.md) |

Full details: [docs/install.md](docs/install.md).

## Try it in one minute

Open **Apps → Chesterton** as a Jira admin. The first time, Jira asks you to **Allow access** so Chesterton can read and update work items as you; accept it once. On a site with no fences, Chesterton then offers a guided tour:

1. Click **Load the sample workspace**. Pick a project. On a brand-new site with no projects, Chesterton links you to Jira to create one first (any software space works; Jira now calls projects spaces). It adds four sample work items (labelled `chesterton-demo`) and five fences that point at them.
2. The tour then has three **Do it** buttons. Each makes a real change in Jira and says what to expect:
   - **Propose something we already ruled out.** Creates *"Move user sessions to MongoDB"*. Within seconds Chesterton comments that this may go against *"Postgres is the only store for order data"*, which considered and rejected MongoDB.
   - **Make an assumption stop being true.** Adds a third `mobile-client` work item. *"REST for the mobile API"* goes **under review**, because its condition "fewer than 3 mobile clients" just broke.
   - **Let the reason go away.** Moves the finance dependency to Done. *"Keep the 2am CSV export"* becomes **safe to remove**, and its guard drops from blocking to a warning until the owner takes the fence down.
3. Decision Weather on the same page updates as each step lands. Open any work item from the tour to see the Chesterton panel.
4. Ask from a coding agent. Rovo chat only exists on sites with Rovo (it isn't on developer sites), so the quickest way to put a question to Chesterton is through MCP: an admin turns on *Expose tools to MCP-compatible apps* for Chesterton, then Claude Code or Cursor connects as in [docs/mcp.md](docs/mcp.md). Ask it to "remove the redundant retry wrapper in `src/checkout/payment.ts`": it calls `why`, gets the payment retry fence and its owner, and stops. On a site with Rovo, the **Chesterton** agent answers the same questions in chat. The demo video shows the MCP run.

You can do the same steps by hand in Jira instead of using the buttons. The demo can also be loaded from **Chesterton settings → Try Chesterton in one minute**.

## Use cases

- **After an incident.** When the incident closes with a linked fix, Chesterton drafts the fence for you: the fix, the incident, and a reason about the root cause. Review it and put it up. Nobody removes the fix without seeing why it exists, and the fence becomes safe to remove when the root cause is fixed for good.
- **Architecture decisions.** Record the call and its rejected options. When someone proposes a rejected option again, they get the earlier reasoning instead of a repeat of the meeting. When the conditions change, the decision reopens on its own.
- **Cost clean-ups.** Fence each "we keep this because…" resource with a reason. Fences that become *safe to remove* make a ready-made list of things you can delete.
- **Process rules.** "Two approvers for refunds over $500" carries the condition that justified it. When fraud drops, the rule comes up for review instead of living forever.
- **Onboarding.** New engineers ask the Rovo agent "why is this like this?" and get the decision, the incident and the owner instead of folklore.
- **AI coding agents.** Agents check a diff before they make it, and learn that a "redundant" loop is the fix for a known incident.

## Development

```text
src/
  core/        Pure domain logic, no Forge imports: checks, status rules, diff parsing,
               guards, contradiction matching, reason trails, assumption compiler,
               Decision Weather, hash-chained audit log, validation, fences-as-code
  app/         FenceService: the use cases, written against a repository interface
  storage/     In-memory repository (tests) and Forge SQL repository (production)
  adapters/    Jira REST and Teamwork Graph
  graph/       Persisted Teamwork Graph query catalogue
  forge/       Resolvers, triggers, Rovo actions, demo data, comment templates
static/app/    Custom UI: React 19, Vite, Atlassian design tokens, Motion
apps/bitbucket Companion Forge app: the merge check
site/          Landing site: React 19, three.js hero, the live assumption compiler
rovo/          Agent prompt and the reusable Rovo skill (SKILL.md)
scripts/       Teamwork Graph query registration, manifest validation
test/          Vitest suites for core, service, adapters, races, merge check
docs/          Architecture, assumptions, MCP, Bitbucket, Teamwork Graph, security, demo
```

```bash
npm test                         # 190 core, service, adapter and Bitbucket tests
npm run typecheck && npm run lint
npm run manifest:check           # Forge's own manifest validator, no login needed
npm --prefix static/app run dev  # the full UI on a realistic sample workspace, no Jira needed
npm --prefix static/app test     # 14 UI tests
npm --prefix site run dev        # the landing site
```

The UI preview runs the real engine (compiler, matcher, status rules, weather) against a sample workspace, so you can design and test every screen without deploying. Add `?module=chesterton-issue-panel` to see the work item panel, `?module=chesterton-settings` for settings, and `?still` to turn off animation.

Design notes and trade-offs are in [docs/architecture.md](docs/architecture.md). Highlights:

- **The core is pure.** Everything that decides anything is plain TypeScript with no Forge imports, so it is fully unit tested and has 97% line coverage.
- **Fail loud.** A check that can't run reports *unknown*. It never quietly passes or fails.
- **Tamper-evident history.** Every fence event is hashed with the one before it. The UI shows whether the chain is intact.
- **The merge check reads fences from the target branch**, so a pull request can't delete a fence to get past it.
- **Saves are compare-and-set.** An evaluation that started before someone edited or retired a fence is discarded, and only the invocation that saved a status change posts the comment.
- **Two apps, by necessity.** Forge apps can't combine Jira (site) and Bitbucket (workspace) scopes, so the merge check is a small companion app that reads fences-as-code.

## How Chesterton compares

| | Explains "why" | Blocks changes | Reopens decisions itself | Runs on Atlassian |
|---|---|---|---|---|
| ADRs and wiki pages | Yes, if someone finds them | No | No | Partly |
| Code search and code-context tools | Yes, from indexed code | No | No | Some |
| AI "why is this code here?" assistants | Yes, from code and chat | No | No | No |
| **Chesterton** | **Yes, with incidents and owners** | **Jira, Bitbucket, agents** | **Yes: tripwires and "safe to remove"** | **Yes** |

## Security and privacy

- Runs entirely on Forge. Data lives in Forge SQL and KVS inside your Atlassian site's environment, and there are no external calls.
- Teamwork Graph checks run as the viewing user, so nobody sees graph data they can't already see.
- Overrides need a written reason, which is recorded in the fence's history.
- See [docs/security.md](docs/security.md) for scopes and the threat model.

## Built for Codegeist 2026

Chesterton is an entry in [Codegeist 2026](https://codegeist2026.devpost.com/), built on Atlassian Forge with Rovo and Atlassian's MCP server. The code was written with help from Claude (Anthropic) as a coding assistant. The design, decisions and review are the team's own.

## License

[MIT](LICENSE)
