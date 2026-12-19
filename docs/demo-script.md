# Demo video script

**The submitted video is [on YouTube](https://youtu.be/VRtxQpvlTAA) (2:41).** It's built in [`video/`](../video/README.md), with its voiceover script in [`video/VOICEOVER.md`](../video/VOICEOVER.md). The script below (about 4:40) is for recording a longer live screen walkthrough instead.

The Codegeist rules ask for a video **under 5 minutes** on YouTube. This script runs about 4:40. Record at 1440p on chesterton-judge with the production app. Before each take, click **Start over** on the tour, then **Load the sample workspace**, so every key and comment is fresh. Work item keys below are placeholders: the tour shows the real ones.

| Time | Show | Say |
|---|---|---|
| 0:00 | Black screen, then the Chesterton quote | "Don't ever take a fence down until you know the reason it was put up." |
| 0:08 | A pull request removing `withRetry` | "In March, a payment timeout dropped 4% of orders. Someone added a retry. In June, a tidy-up removed it. The outage came back. The decision existed, but its memory didn't." |
| 0:30 | Chesterton home: the tour card, then **Load the sample workspace** | "Chesterton turns decisions into fences: what was decided, why, what was rejected, and what has to stay true. A minute from now, five of them are watching this Jira space." |
| 0:45 | Open the REST fence. Show its assumption "Fewer than 3 mobile clients" with its live result | "Assumptions are written in plain words. Chesterton compiles each one into a Jira check and runs it: two mobile clients today, so it holds." |
| 1:05 | Tour step 1, **Do it**. Open the new work item and its Chesterton comment, then the panel | "Someone proposes moving sessions to MongoDB. Chesterton spots that MongoDB was considered and rejected, and shows the reasoning before anyone writes code." |
| 1:30 | In the panel, **Go ahead anyway**, then Cancel | "You can still go ahead, but you have to say why, and that goes on the fence's record." |
| 1:40 | Tour step 2, **Do it**. The weather changes; the REST fence is **under review** | "A third mobile client ships. The condition breaks, and the decision reopens itself. Nobody had to remember to check." |
| 2:00 | Tour step 3, **Do it**. The CSV fence is **safe to remove** | "The other way round: the 2am export existed for finance, and finance has moved off it. The reason is gone, so the fence can come down. Its guard drops to a warning, and nothing comes down until the owner says so." |
| 2:25 | An incident (a Bug labelled `incident`) linked to its fix. Move the fix, then the incident, to Done. Show the 📝 comment and the **Suggested fence** card | "Who writes all these fences? When an incident closes with a linked fix, Chesterton drafts the fence for you: the fix, the incident, and a reason about the root cause, not the ticket." |
| 2:50 | **Review the draft**: the wizard opens filled in. Step through to Assumptions, then **Save** | "Review it, put it up, and the fix that saved you is guarded from now on." |
| 3:10 | Claude Code in the shop repo: "remove the redundant retry wrapper in payment.ts". It calls `chesterton-why` and stops, naming FENCE-1 and its owner | "Coding agents get the same memory through Atlassian's MCP server. The agent asks why the code exists, learns it's an incident fix and who owns it, and stops." |
| 3:40 | Bitbucket pull request with the merge check blocked | "In Bitbucket, the merge check reads the fences from the target branch and blocks the change, with the reason and how to override." |
| 4:05 | A fence's history with "Tamper-evident trail intact" | "Every confirmation, override and status change is on a hash-chained timeline." |
| 4:20 | Decision Weather in dark mode, then the logo | "Chesterton: every fence has a reason. Runs on Atlassian, on Forge, with Rovo MCP." |

If you record on a site with Rovo, you can swap the 3:10 scene for the Chesterton agent in Rovo chat answering "Why does the payment retry loop exist?".

## Recording checklist

- [ ] **Start over**, then **Load the sample workspace**, before each take
- [ ] For a clean board, give your account *Delete work items* in the space, or Start over only relabels old sample work items
- [ ] For the 2:25 scene: an incident (Bug labelled `incident` and `chesterton-demo`) and its fix, linked, both still open
- [ ] Dismiss Jira's Quickstart panel so it isn't in the shot
- [ ] Browser zoom at 110%, notifications off
- [ ] Jira in light mode for the main flow, dark mode for the closing shot
- [ ] Claude Code connected to the Chesterton MCP endpoint (`claude --mcp-config mcp.json` in the shop repo), with `skills/chesterton/SKILL.md` installed and the admin toggle *Expose tools to MCP-compatible apps* on
- [ ] Bitbucket repository with `.chesterton/fences.json` committed and the merge check on `main` (Required needs Premium; on Free it shows as a recommended check, which is fine for the video)
- [ ] Captions on, and the upload set to **Public** or **Unlisted** on YouTube
