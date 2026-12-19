# Demo video script (4:30)

The Codegeist rules ask for a video **under 5 minutes** on YouTube. This script runs about 4:30. Record at 1440p in Jira on a clean site, so the guided tour (Load the sample workspace, then the three Do it buttons) can be shown live.

| Time | Show | Say |
|---|---|---|
| 0:00 | Black screen, then the Chesterton quote | "Don't ever take a fence down until you know the reason it was put up." |
| 0:08 | A pull request removing `withRetry` | "In March, a payment timeout dropped 4% of orders. Someone added a retry. In June, a tidy-up removed it. The outage came back. The decision existed, but its memory didn't." |
| 0:30 | Chesterton home, Decision Weather | "Chesterton turns decisions into fences: what was decided, why, what was rejected, and what has to stay true. Then it guards them and tells you when they can come down." |
| 0:45 | Click **Put up a fence**. Fill in the title, decision and why | "Here's the REST-versus-GraphQL call. Two mobile clients didn't justify a gateway, and GraphQL was rejected." |
| 1:05 | Assumptions step: type "Fewer than 3 mobile clients" and add the JQL | "This is the important part. I write the assumption in plain words. Chesterton compiles it into a Jira check and runs it right now: 2 clients, so it holds." |
| 1:30 | Save. The fence is standing | "From now on it re-checks every night and whenever a related work item changes." |
| 1:40 | Create a work item "Move user sessions to MongoDB" | "A month later, someone proposes MongoDB." |
| 1:50 | The Chesterton comment appears, and the panel shows the contradiction | "Chesterton spots that MongoDB was considered and rejected, and shows the reasoning before anyone writes code. You can still go ahead, but you have to say why, and that goes on the record." |
| 2:15 | Add the `mobile-client` label to a third work item. The fence goes **under review** | "Now a third mobile client ships. The condition breaks and the decision reopens itself. Nobody had to remember to check." |
| 2:40 | The CSV export fence. Move OPS-77 to Done. It becomes **safe to remove** | "The other way round: the 2am export existed for finance. Finance moved off it. The reason is gone, so Chesterton says the fence can come down, and its guard drops to a warning. Nothing comes down until the owner says so." |
| 3:05 | Claude Code over MCP: "remove the redundant retry wrapper" (Rovo chat if you record on a site with Rovo) | "Anyone can ask Chesterton why something exists, from chat or from a coding agent. It answers with the incident, the fence and who owns it, and the agent stops." |
| 3:25 | Claude Code in a terminal: "simplify payment.ts" → `chesterton-check-diff` → STOP | "The same tools are on MCP. Here a coding agent tries to simplify the checkout, checks its diff, and stops: it learns the loop is an incident fix." |
| 3:50 | Bitbucket pull request with the merge check blocked | "In Bitbucket, the merge check reads the fences from the target branch and flags the change as blocked, with the reason and how to override." |
| 4:10 | Fence history with "Tamper-evident trail intact" | "Every confirmation, override and status change is on a hash-chained timeline." |
| 4:20 | Home in dark mode, then the logo | "Chesterton: every fence has a reason. Runs on Atlassian, on Forge, Rovo and the Teamwork Graph." |

## Recording checklist

- [ ] Fresh demo data, with the work item keys noted
- [ ] Browser zoom at 110%, notifications off
- [ ] Jira in light mode for the main flow, dark mode for the closing shot
- [ ] Claude Code connected to the Chesterton MCP endpoint, with `skills/chesterton/SKILL.md` installed
- [ ] Bitbucket repository with `.chesterton/fences.json` committed and the merge check on `main` (Required needs Premium; on Free it shows as a recommended check, which is fine for the video)
- [ ] Captions on, and the upload set to **Public** or **Unlisted** on YouTube
