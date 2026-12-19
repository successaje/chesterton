# Chesterton demo video

The Codegeist demo video, made with [Remotion](https://www.remotion.dev/) (React → MP4). 1920×1080, 30 fps, about 3½ minutes.

## Add the voiceover

1. Generate the eleven clips from [VOICEOVER.md](VOICEOVER.md).
2. Save them as `public/vo/vo-01.mp3` … `public/vo/vo-11.mp3` (`.wav` or `.m4a` work too).
3. Optional: put a music bed at `public/music.mp3`. The current render uses "Ambient Piano Ambient Technology" by AudioDollar, from Pixabay (Pixabay Content License): https://pixabay.com/music/ambient-ambient-piano-ambient-technology-554832/. The file is not committed, because that licence doesn't allow sharing the track on its own.
4. Render again. Each scene stretches or shrinks to fit its clip (0.5 s before the voice, 0.9 s after), so nothing needs retiming by hand. A scene with no clip keeps its default length.

## Render

```bash
npm install
npm run render        # → out/chesterton-demo.mp4
npm run master        # → out/chesterton-demo-master.mp4, loudness set for YouTube (-14 LUFS)
npm run studio        # live editor at http://localhost:3000
```

Rendering uses the headless Chromium already installed by Playwright, if there is one (see `remotion.config.ts`).

## Scenes

| # | Scene | Footage |
|---|---|---|
| 1 | Cold open: the quote and a fence | Motion graphics |
| 2 | The problem: the retry that got removed | Motion graphics |
| 3 | Meet Chesterton: Remember, Guard, Wake up | Motion graphics |
| 4 | Put up a fence: plain words become a live check | Real Jira, then real typing frames from the app |
| 5 | Guard in Jira: the MongoDB warning, and overrides | Real Jira (chesterton-judge) |
| 6 | Wake up: a third mobile client; Decision Weather; safe to remove | Motion graphics, then the app |
| 7 | Fences from incidents | Real Jira: the suggestion and the pre-filled draft |
| 8 | Coding agents over MCP | A real Claude Code run, lightly trimmed |
| 9 | Bitbucket merge check | Real Bitbucket pull request |
| 10 | Built on Atlassian | The fence history, platform badges |
| 11 | Close | Logo and tagline |

## Footage

- `public/real/`: screenshots of the production app on chesterton-judge and the demo Bitbucket repository, taken on 19 Dec 2026.
- `public/shots/`: sharp 2× captures of the app from the local preview (`static/app`, `npm run dev`), taken with `node scripts/capture.mjs`. Run it again after a UI change; pass a name to capture one shot, such as `node scripts/capture.mjs typing`.
- `public/logos/`: monochrome product marks from [Simple Icons](https://simpleicons.org/). Atlassian, Jira, Bitbucket and Claude are trademarks of their owners; they appear only to name the products Chesterton works with.
