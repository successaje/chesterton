# Chesterton demo video: voiceover

Eleven short clips, one per scene. Generate each one as its own audio file, named as shown (`vo-01.mp3` to `vo-11.mp3`; `.wav` works too), and put them in `video/public/vo/`. The video sets each scene's length from its clip, so you don't need to hit exact timings: the estimates are only a guide. Total: about 3 minutes 30 seconds.

## Voice direction

- **Voice:** warm, calm and confident. A senior engineer explaining something they're proud of, not an advert. Mid-low pitch.
- **Pace:** about 150 words a minute. Unhurried, with a short pause at each full stop.
- **Pauses:** `…` means a beat of about half a second. Leave about 0.3 s of silence at the start and end of each clip.
- **Pronunciation:**
  - Chesterton: *CHESS-ter-tun*
  - Rovo: *ROH-voh*
  - Forge: one syllable
  - Jira: *JEE-ruh*
  - MCP: say the letters, *em-see-pee*
  - JQL: *jay-queue-ell*
  - FENCE-1: *fence one*
  - Postgres: *POST-gress*
  - MongoDB: *MONG-go dee-bee*

## Script

| File | Scene | On screen | Voiceover | Est. |
|---|---|---|---|---|
| `vo-01` | Cold open | A quote types itself; a fence builds from three posts | "There's an old rule: don't take a fence down… until you know why it was put up. Software teams break it every week." | 0:10 |
| `vo-02` | The problem | A timeline: the March outage, the retry fix, the June tidy-up, the outage again | "In March, a payment timeout dropped four percent of orders. Someone added a retry. In June, a tidy-up removed it… and the outage came back. The decision existed. Its memory didn't." | 0:15 |
| `vo-03` | Meet Chesterton | Logo and tagline; three cards: Remember, Guard, Wake up | "Chesterton turns your team's decisions into fences. It remembers why something exists. It guards it, in Jira, in Bitbucket, and in your coding agents. And it tells you when the reason is gone." | 0:15 |
| `vo-04` | Put up a fence | MacBook with Jira; zoom into the wizard as an assumption is typed and checked live | "A fence is a decision with its reasons. Here, REST over GraphQL, because there are only two mobile clients. I write what has to stay true in plain words… and Chesterton turns it into a live Jira check, and runs it before I save. Two clients. It holds." | 0:22 |
| `vo-05` | Guard in Jira | A new work item, "Move user sessions to MongoDB"; Chesterton's comment and panel slide in | "A month later, someone proposes moving sessions to MongoDB. Chesterton has seen this before. MongoDB was considered and rejected, and it says so, on the work item, before anyone writes a line of code. You can still go ahead… but you'll have to say why, and that goes on the record." | 0:24 |
| `vo-06` | Wake up | A third mobile client lands; the REST fence turns amber, then Decision Weather; the CSV fence turns green | "Then a third mobile client ships. The assumption breaks, and the decision reopens itself. Nobody had to remember to check. It works the other way, too. The two a.m. export existed for finance. Finance moved on. So Chesterton says that fence is safe to remove… and leaves the final call to its owner." | 0:26 |
| `vo-07` | Fences from incidents | An incident closes with a linked fix; a drafted fence appears, already filled in | "And you don't have to write every fence yourself. When an incident closes with a linked fix, Chesterton drafts the fence for that fix. Review it, put it up, and the fix that saved you is protected from then on." | 0:17 |
| `vo-08` | Coding agents over MCP | A terminal: an agent is asked to remove the retry wrapper; it calls Chesterton and stops | "Coding agents get the same memory, through Atlassian's MCP server. Ask one to remove the redundant retry wrapper… it checks with Chesterton first, learns it's the fix for a real incident, and who owns it… and it stops." | 0:18 |
| `vo-09` | Bitbucket | A pull request removing the retry; the Chesterton merge check fails, with the reason | "In Bitbucket, the fences travel with the code. A merge check reads them from the target branch, and flags the pull request with the reason… and how to override it." | 0:13 |
| `vo-10` | Built on Atlassian | The history trail with "Tamper-evident trail intact"; an architecture strip: Forge, Jira, Bitbucket, Rovo, MCP | "Every confirmation, override and status change lands on a tamper-evident history. Chesterton runs entirely on Atlassian Forge, with Forge SQL, Rovo, and MCP… and a companion app for Bitbucket." | 0:15 |
| `vo-11` | Close | The fence logo, "Every fence has a reason", Codegeist 2026 | "Chesterton. Every fence has a reason." | 0:05 |

## Plain text, for pasting into a voice generator

Paste one block at a time and save each result under the name above it.

**vo-01**
There's an old rule: don't take a fence down… until you know why it was put up. Software teams break it every week.

**vo-02**
In March, a payment timeout dropped four percent of orders. Someone added a retry. In June, a tidy-up removed it… and the outage came back. The decision existed. Its memory didn't.

**vo-03**
Chesterton turns your team's decisions into fences. It remembers why something exists. It guards it, in Jira, in Bitbucket, and in your coding agents. And it tells you when the reason is gone.

**vo-04**
A fence is a decision with its reasons. Here, REST over GraphQL, because there are only two mobile clients. I write what has to stay true in plain words… and Chesterton turns it into a live Jira check, and runs it before I save. Two clients. It holds.

**vo-05**
A month later, someone proposes moving sessions to MongoDB. Chesterton has seen this before. MongoDB was considered and rejected, and it says so, on the work item, before anyone writes a line of code. You can still go ahead… but you'll have to say why, and that goes on the record.

**vo-06**
Then a third mobile client ships. The assumption breaks, and the decision reopens itself. Nobody had to remember to check. It works the other way, too. The two a.m. export existed for finance. Finance moved on. So Chesterton says that fence is safe to remove… and leaves the final call to its owner.

**vo-07**
And you don't have to write every fence yourself. When an incident closes with a linked fix, Chesterton drafts the fence for that fix. Review it, put it up, and the fix that saved you is protected from then on.

**vo-08**
Coding agents get the same memory, through Atlassian's MCP server. Ask one to remove the redundant retry wrapper… it checks with Chesterton first, learns it's the fix for a real incident, and who owns it… and it stops.

**vo-09**
In Bitbucket, the fences travel with the code. A merge check reads them from the target branch, and flags the pull request with the reason… and how to override it.

**vo-10**
Every confirmation, override and status change lands on a tamper-evident history. Chesterton runs entirely on Atlassian Forge, with Forge SQL, Rovo, and MCP… and a companion app for Bitbucket.

**vo-11**
Chesterton. Every fence has a reason.

## Music (optional)

A quiet, warm bed under the voice works best: soft piano or plucked strings around 90 BPM, ducked about 18 dB below the voice. Put it at `video/public/music.mp3` and the video mixes it in, louder over the open and the close. Use only music you have the rights to, such as a track from YouTube's Audio Library.
