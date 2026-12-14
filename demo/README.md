# Demo Video

**Watch:** https://zahmed2-3.github.io/personal-finance-tracker/demo/demo.mp4

`demo.mp4` is an 89-second, 1920×1080 walkthrough of the Personal Finance Tracker with on-screen captions. It is generated automatically by `record-demo.js` using **Playwright** (to drive the browser) and **ffmpeg** (to encode the MP4). It uses fictional sample data only.

## What it shows

| # | Caption | Feature |
|---|---------|---------|
| — | Title card | Project name, course, tech stack |
| 1 | Income & expense tracking | Balance, income, and expense totals |
| 2 | Add income and expenses | Adding a paycheck and a grocery expense |
| 3 | Edit any transaction | Editing an amount; totals update |
| 4 | Monthly budget & spending warnings | On track → warning at 80%+ → over budget |
| 5 | Category & monthly spending charts | Hover tooltips, This Month / All Time, 6-month trend |
| 6 | Savings goals & progress bars | Creating a goal, adding money, reaching a goal |
| 7 | Filter transactions & export to CSV | Type + category filters, CSV download with preview |
| 8 | Saved automatically with localStorage | Page reload keeps everything |
| — | Closing card | Live site and source code links |

## Regenerate the video

Requirements: [Node.js](https://nodejs.org/) 18+, [ffmpeg](https://ffmpeg.org/), and Google Chrome.

```bash
cd demo
npm install            # installs Playwright (uses your installed Chrome, no browser download needed)
node record-demo.js    # writes demo/demo.mp4 (about 90 seconds to record)
```

- If ffmpeg isn't on your PATH, set `FFMPEG` to its full path first (PowerShell: `$env:FFMPEG = "C:\path\to\ffmpeg.exe"`).
- To use Playwright's own Chromium instead of Chrome: `npx playwright install chromium`, then set `PW_CHANNEL` to an empty string.

## How it works

1. Playwright opens `../index.html` in headless Chrome at 1440×810 CSS pixels, rendered at 1920×1080 for sharp text.
2. Sample data (a fictional student's last six months) is written to `localStorage`, with dates relative to the day you record, so the charts always look current.
3. The script clicks and types through each feature. Captions, a visible cursor, and the title/closing cards are overlays injected only during recording. The app's own files are not modified.
4. Chrome's screencast frames are piped into ffmpeg, which repeats frames as needed to produce a steady 30 fps H.264 MP4 (`yuv420p`, `+faststart` for instant web playback).
