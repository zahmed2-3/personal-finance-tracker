/**
 * Records the Artifact 5 demo video: demo/demo.mp4
 *
 * How it works
 *   1. Playwright opens the app (../index.html) in Chrome at 1440x810 (rendered at 1920x1080).
 *   2. It loads fictional sample data into localStorage (no real financial data).
 *   3. A scripted walkthrough clicks and types through every feature, with
 *      captions, a visible cursor, and title/closing cards drawn on top of the
 *      page. These overlays are injected only while recording; app files are not changed.
 *   4. Chrome's screencast frames are piped straight into ffmpeg, which encodes an
 *      H.264 MP4 at a constant 30 fps.
 *
 * Usage (from this folder):
 *   npm install
 *   node record-demo.js
 *
 * Requirements
 *   - Google Chrome installed (set PW_CHANNEL="" to use Playwright's own Chromium instead,
 *     after running `npx playwright install chromium`)
 *   - ffmpeg on PATH, or set the FFMPEG environment variable to its full path
 */

const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

// ===== Settings =====
const APP_URL = pathToFileURL(path.resolve(__dirname, "..", "index.html")).href;
const OUTPUT = path.join(__dirname, "demo.mp4");
const DOWNLOADS = path.join(__dirname, ".downloads");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const CHANNEL = process.env.PW_CHANNEL ?? "chrome";
const FPS = 30;
const VIEWPORT = { width: 1440, height: 810 };
const SCALE = 1920 / 1440; // render at 1920x1080 so text is sharp
const STORAGE_KEY = "financeTracker.v1";
const TOTAL_STEPS = 8;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ===== Fictional sample data (a college student's budget) =====
function buildSampleData() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  // Date `monthOffset` months from now; days in the current month never go past today.
  const dateFor = (monthOffset, day) => {
    const safeDay = monthOffset === 0 ? Math.min(day, now.getDate()) : day;
    const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, safeDay);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const cents = (n) => Math.round(n * 100) / 100;

  const transactions = [];
  const add = (type, amount, category, monthOffset, day, description) => {
    transactions.push({
      id: `demo-${transactions.length + 1}`,
      type,
      amount: cents(amount),
      category,
      date: dateFor(monthOffset, day),
      description,
      createdAt: transactions.length + 1,
    });
  };

  // [months ago, groceries, dining, entertainment, transportation, utilities]
  const pastMonths = [
    [-5, 312.4, 88.5, 45.0, 52.1, 68.2],
    [-4, 284.9, 112.75, 120.0, 47.3, 71.05],
    [-3, 330.15, 64.2, 38.0, 58.8, 74.4],
    [-2, 298.6, 141.3, 210.0, 61.25, 66.9],
    [-1, 352.8, 97.4, 85.5, 49.9, 79.35],
  ];
  for (const [m, groceries, dining, fun, transport, utilities] of pastMonths) {
    add("income", 925, "Salary", m, 1, "Campus job paycheck");
    add("expense", 950, "Housing", m, 1, "Rent");
    add("expense", groceries * 0.55, "Groceries", m, 6, "Safeway");
    add("expense", utilities, "Utilities", m, 8, "Electric & internet");
    add("expense", transport, "Transportation", m, 12, "Bus pass");
    add("income", 925, "Salary", m, 15, "Campus job paycheck");
    add("expense", dining, "Food & Dining", m, 17, "Dinner with friends");
    add("expense", groceries * 0.45, "Groceries", m, 20, "Costco");
    add("expense", fun, "Entertainment", m, 23, "Movies & games");
  }
  // This month so far
  add("income", 925, "Salary", 0, 1, "Campus job paycheck");
  add("expense", 950, "Housing", 0, 1, "Rent");
  add("expense", 82.45, "Groceries", 0, 3, "Safeway");
  add("expense", 55, "Utilities", 0, 5, "Electric & internet");
  add("expense", 38.2, "Transportation", 0, 7, "Bus pass");
  add("expense", 26.75, "Food & Dining", 0, 9, "Lunch on campus");
  add("expense", 15.99, "Entertainment", 0, 10, "Streaming subscription");

  return {
    transactions,
    budget: { monthlyLimit: 0 },
    goals: [
      { id: "goal-1", name: "New Laptop", target: 1200, saved: 450, createdAt: 1 },
      { id: "goal-2", name: "Spring Break Trip", target: 600, saved: 520, createdAt: 2 },
    ],
  };
}

// ===== On-screen overlays (captions, cursor, cards) — injected into the page =====
function installOverlays() {
  const css = `
    #demo-overlay, #demo-overlay * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    .demo-fade { transition: opacity 0.35s ease, transform 0.35s ease; }
    .demo-hidden { opacity: 0 !important; pointer-events: none; }
    #demo-caption {
      position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
      z-index: 2147483000; display: flex; align-items: center; gap: 16px;
      width: max-content; max-width: 1180px; padding: 14px 24px 14px 16px;
      background: rgba(17, 24, 39, 0.95); color: #fff; border-radius: 16px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
    }
    #demo-step {
      flex-shrink: 0; padding: 6px 11px; border-radius: 10px;
      background: #4f46e5; font-size: 15px; font-weight: 700; letter-spacing: 0.02em;
    }
    #demo-title { display: block; font-size: 22px; font-weight: 700; line-height: 1.25; }
    #demo-text { display: block; font-size: 16.5px; color: #d1d5db; line-height: 1.35; margin-top: 2px; }
    #demo-card {
      position: fixed; inset: 0; z-index: 2147483100; display: grid; place-items: center;
      background: linear-gradient(135deg, #312e81 0%, #4f46e5 50%, #7c3aed 100%); color: #fff; text-align: center;
    }
    #demo-card .inner { max-width: 980px; padding: 0 40px; }
    #demo-card .badge {
      display: inline-block; padding: 7px 16px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.16); font-size: 18px; font-weight: 600; letter-spacing: 0.04em;
    }
    #demo-card h1 { font-size: 64px; margin: 22px 0 14px; line-height: 1.1; }
    #demo-card p { font-size: 24px; line-height: 1.45; margin: 0 0 10px; color: #e0e7ff; }
    #demo-card .small { font-size: 18px; color: #c7d2fe; margin-top: 22px; }
    #demo-card .url {
      display: inline-block; margin: 8px 0 6px; padding: 12px 24px; border-radius: 14px;
      background: #fff; color: #312e81; font-size: 28px; font-weight: 700;
    }
    #demo-panel {
      position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
      z-index: 2147483050; width: 900px; max-width: 92vw; padding: 22px 26px;
      background: #fff; color: #111827; border-radius: 18px;
      box-shadow: 0 25px 70px rgba(0, 0, 0, 0.4); border: 1px solid #e5e7eb;
    }
    #demo-panel-title { font-size: 20px; font-weight: 700; margin-bottom: 4px; }
    #demo-panel-sub { font-size: 15px; color: #6b7280; margin-bottom: 14px; }
    #demo-panel pre {
      margin: 0; padding: 14px 16px; border-radius: 10px; background: #f3f4f6;
      font: 15px/1.6 Consolas, "Cascadia Mono", monospace; white-space: pre; overflow: hidden;
    }
    #demo-cursor {
      position: fixed; left: 0; top: 0; z-index: 2147483200; pointer-events: none;
      width: 28px; height: 28px; transform: translate(720px, 405px);
      transition-property: transform; transition-timing-function: cubic-bezier(0.45, 0, 0.2, 1);
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35));
    }
    /* No cursor over the title and closing cards */
    #demo-card:not(.demo-hidden) ~ #demo-cursor { opacity: 0; }
    .demo-ripple {
      position: fixed; z-index: 2147483150; pointer-events: none; width: 44px; height: 44px;
      margin: -22px 0 0 -22px; border-radius: 50%; background: rgba(79, 70, 229, 0.35);
      animation: demo-ripple 0.55s ease-out forwards;
    }
    @keyframes demo-ripple { from { transform: scale(0.3); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
  `;

  let cursorX = 720;
  let cursorY = 405;

  const setup = () => {
    if (document.getElementById("demo-overlay")) return;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);

    const root = document.createElement("div");
    root.id = "demo-overlay";
    root.innerHTML = `
      <div id="demo-caption" class="demo-fade demo-hidden">
        <span id="demo-step"></span>
        <div><strong id="demo-title"></strong><span id="demo-text"></span></div>
      </div>
      <div id="demo-panel" class="demo-fade demo-hidden">
        <div id="demo-panel-title"></div><div id="demo-panel-sub"></div><pre id="demo-panel-body"></pre>
      </div>
      <div id="demo-card" class="demo-fade demo-hidden"><div class="inner"></div></div>
      <svg id="demo-cursor" viewBox="0 0 28 28" aria-hidden="true">
        <path d="M5 3 L5 23 L10.5 18 L14 26 L17.5 24.5 L14 16.8 L21.5 16.8 Z"
              fill="#111827" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>`;
    document.body.append(root);
  };

  const el = (id) => document.getElementById(id);

  window.__demo = {
    caption(step, title, text) {
      el("demo-step").textContent = step;
      el("demo-title").textContent = title;
      el("demo-text").textContent = text;
      el("demo-caption").classList.remove("demo-hidden");
    },
    hideCaption() { el("demo-caption").classList.add("demo-hidden"); },
    card(html) {
      el("demo-card").querySelector(".inner").innerHTML = html; // fixed text written in this script
      el("demo-card").classList.remove("demo-hidden");
    },
    hideCard() { el("demo-card").classList.add("demo-hidden"); },
    panel(title, sub, body) {
      el("demo-panel-title").textContent = title;
      el("demo-panel-sub").textContent = sub;
      el("demo-panel-body").textContent = body;
      el("demo-panel").classList.remove("demo-hidden");
    },
    hidePanel() { el("demo-panel").classList.add("demo-hidden"); },
    cursor(x, y, ms) {
      const c = el("demo-cursor");
      c.style.transitionDuration = `${ms}ms`;
      c.style.transform = `translate(${x - 5}px, ${y - 3}px)`; // tip of the arrow at (x, y)
      cursorX = x;
      cursorY = y;
    },
    pulse() {
      const ripple = document.createElement("div");
      ripple.className = "demo-ripple";
      ripple.style.left = `${cursorX}px`;
      ripple.style.top = `${cursorY}px`;
      document.body.append(ripple);
      setTimeout(() => ripple.remove(), 700);
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
}

// ===== Recorder: Chrome screencast frames -> ffmpeg (constant frame rate) =====
async function startRecorder(page) {
  const ffmpeg = spawn(FFMPEG, [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    // Screencast JPEGs are full-range; convert to standard TV range so every player shows correct colors.
    "-vf", "scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p",
    "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p",
    "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-movflags", "+faststart",
    OUTPUT,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const finished = new Promise((resolve, reject) => {
    ffmpeg.on("error", reject);
    ffmpeg.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });

  const cdp = await page.context().newCDPSession(page);
  let startTime = null;
  let lastTime = 0;
  let framesWritten = 0;
  let lastFrame = null;

  // Chrome only sends a frame when the screen changes, so repeat the previous
  // frame until the next one arrives to keep a steady 30 fps.
  const fillUntil = (time) => {
    const target = Math.round((time - startTime) * FPS);
    while (framesWritten < target) {
      ffmpeg.stdin.write(lastFrame);
      framesWritten += 1;
    }
  };

  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    const frame = Buffer.from(data, "base64");
    const time = metadata.timestamp;
    if (startTime === null) startTime = time;
    if (time < lastTime) return; // ignore out-of-order frames
    if (lastFrame) fillUntil(time);
    lastFrame = frame;
    lastTime = time;
  });

  const start = () => cdp.send("Page.startScreencast", {
    format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1,
  });
  await start();

  return {
    // Chrome usually keeps the screencast running across a reload; restart only if it stopped.
    restart: () => start().catch((err) => {
      if (!/already active/i.test(err.message)) throw err;
    }),
    async stop() {
      await cdp.send("Page.stopScreencast").catch(() => {});
      fillUntil(Date.now() / 1000);
      ffmpeg.stdin.write(lastFrame); // final frame
      ffmpeg.stdin.end();
      await finished;
      return framesWritten + 1;
    },
  };
}

// ===== Interaction helpers (move the visible cursor, then act) =====
let cursor = { x: 720, y: 405 };

async function moveCursor(page, x, y) {
  const distance = Math.hypot(x - cursor.x, y - cursor.y);
  const ms = Math.round(Math.min(850, Math.max(250, distance * 0.8)));
  await page.evaluate(([cx, cy, d]) => window.__demo.cursor(cx, cy, d), [x, y, ms]);
  await page.mouse.move(x, y, { steps: 6 }); // real pointer too, so hover effects show
  await sleep(ms + 60);
  cursor = { x, y };
}

async function pointAt(page, locator, pause = 0) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Element not visible: ${locator}`);
  await moveCursor(page, box.x + box.width / 2, box.y + box.height / 2);
  if (pause) await sleep(pause);
}

async function click(page, locator) {
  await pointAt(page, locator);
  await page.evaluate(() => window.__demo.pulse());
  await locator.click();
  await sleep(250);
}

async function typeInto(page, locator, text) {
  await click(page, locator);
  await locator.fill("");
  await locator.pressSequentially(text, { delay: 65 });
  await sleep(200);
}

async function choose(page, locator, value) {
  // Native dropdown menus don't show up in recordings, so point + select directly.
  await pointAt(page, locator);
  await page.evaluate(() => window.__demo.pulse());
  await locator.selectOption(value);
  await sleep(450);
}

async function scrollToSection(page, selector, offset = 16) {
  await page.evaluate(([sel, off]) => {
    const top = document.querySelector(sel).getBoundingClientRect().top + window.scrollY - off;
    window.scrollTo({ top, behavior: "smooth" });
  }, [selector, offset]);
  await sleep(950);
}

const caption = (page, step, title, text) =>
  page.evaluate(([s, t, x]) => window.__demo.caption(s, t, x), [`${step} / ${TOTAL_STEPS}`, title, text]);

// ===== The walkthrough =====
async function main() {
  fs.rmSync(DOWNLOADS, { recursive: true, force: true });
  const browser = await chromium.launch({ channel: CHANNEL || undefined, headless: true });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    acceptDownloads: true,
    locale: "en-US",
  });
  await context.addInitScript(installOverlays);
  const page = await context.newPage();
  page.on("pageerror", (err) => console.error("Page error:", err.message));

  // Load fictional sample data, then reload so the app starts with it.
  await page.goto(APP_URL);
  await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)),
    [STORAGE_KEY, buildSampleData()]);
  await page.reload();
  await page.evaluate(() => window.__demo.card(`
    <div class="badge">TCSS 490 · Artifact 5</div>
    <h1>Personal Finance Tracker</h1>
    <p>Track income and expenses, set a monthly budget, see spending charts, and save toward goals.</p>
    <p>Built with HTML, CSS &amp; JavaScript. All data stays in your browser (localStorage).</p>
    <p class="small">Demo uses fictional sample data</p>`));
  await sleep(500);

  const recorder = await startRecorder(page);
  const t0 = Date.now();
  const mark = (label) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s  ${label}`);

  // Title card
  mark("title card");
  await sleep(5500);
  await page.evaluate(() => window.__demo.hideCard());
  await sleep(500);

  // 1. Overview
  mark("1 overview");
  await caption(page, 1, "Income & expense tracking",
    "Total balance, income, and expenses are calculated automatically from every transaction.");
  await pointAt(page, page.locator("#total-balance"), 900);
  await pointAt(page, page.locator("#total-income"), 700);
  await pointAt(page, page.locator("#total-expenses"), 900);

  // 2. Add transactions
  mark("2 add");
  await caption(page, 2, "Add income and expenses",
    "Choose Income or Expense, then enter the amount, date, category, and an optional note.");
  await click(page, page.locator('label[for="type-income"]'));
  await typeInto(page, page.locator("#amount"), "925");
  await choose(page, page.locator("#category"), "Salary");
  await typeInto(page, page.locator("#description"), "Campus job paycheck");
  await click(page, page.locator("#form-submit"));
  await pointAt(page, page.locator("#total-income"), 1100);

  await click(page, page.locator('label[for="type-expense"]'));
  await typeInto(page, page.locator("#amount"), "64.30");
  await choose(page, page.locator("#category"), "Groceries");
  await typeInto(page, page.locator("#description"), "Trader Joe's");
  await click(page, page.locator("#form-submit"));
  await pointAt(page, page.locator(".transaction-item").first(), 1200);

  // 3. Edit
  mark("3 edit");
  await caption(page, 3, "Edit any transaction",
    "Click ✎ to load an entry into the form. Totals, budget, and charts update instantly.");
  const groceryRow = page.locator(".transaction-item", { hasText: "Trader Joe's" });
  await click(page, groceryRow.locator(".btn-edit"));
  await sleep(700);
  await typeInto(page, page.locator("#amount"), "72.80");
  await click(page, page.locator("#form-submit"));
  await pointAt(page, groceryRow.locator(".transaction-amount"), 1500);

  // 4. Budget
  mark("4 budget");
  await scrollToSection(page, ".budget", 24);
  await caption(page, 4, "Monthly budget & spending warnings",
    "Set a monthly limit. The bar turns amber at 80% and red when you go over budget.");
  await click(page, page.locator("#budget-edit-btn"));
  await typeInto(page, page.locator("#budget-input"), "1600");
  await click(page, page.locator('#budget-form button[type="submit"]'));
  await pointAt(page, page.locator("#budget-alert"), 1500);
  await click(page, page.locator("#budget-edit-btn"));
  await typeInto(page, page.locator("#budget-input"), "1400");
  await click(page, page.locator('#budget-form button[type="submit"]'));
  await pointAt(page, page.locator("#budget-alert"), 1800);
  await click(page, page.locator("#budget-edit-btn"));
  await typeInto(page, page.locator("#budget-input"), "1200");
  await click(page, page.locator('#budget-form button[type="submit"]'));
  await pointAt(page, page.locator("#budget-alert"), 2400);

  // 5. Charts
  mark("5 charts");
  await scrollToSection(page, ".charts", 20);
  await caption(page, 5, "Category & monthly spending charts",
    "See where money goes this month or all time, plus a 6-month trend. Hover for details.");
  const bars = page.locator("#category-chart .bar-row");
  await pointAt(page, bars.nth(0), 1100);
  await pointAt(page, bars.nth(1), 1000);
  await click(page, page.locator('.segmented-btn[data-period="all"]'));
  await pointAt(page, bars.nth(1), 1000);
  const columns = page.locator("#trend-chart .column");
  await pointAt(page, columns.nth(3), 1000);
  await pointAt(page, columns.nth(5), 1200);

  // 6. Savings goals
  mark("6 goals");
  await scrollToSection(page, ".goals", 20);
  await caption(page, 6, "Savings goals & progress bars",
    "Create a goal, add money as you save, and watch the progress bar fill up.");
  await click(page, page.locator("#goal-new-btn"));
  await typeInto(page, page.locator("#goal-name"), "Emergency Fund");
  await typeInto(page, page.locator("#goal-target"), "1500");
  await click(page, page.locator('#goal-form button[type="submit"]'));
  await sleep(500);
  const tripGoal = page.locator(".goal", { hasText: "Spring Break Trip" });
  await click(page, tripGoal.locator(".goal-add-btn"));
  await typeInto(page, tripGoal.locator(".goal-contribute input"), "80");
  await click(page, tripGoal.locator('.goal-contribute button[type="submit"]'));
  await pointAt(page, tripGoal.locator(".goal-status"), 2200);

  // 7. Filters + CSV export
  mark("7 filters/export");
  await scrollToSection(page, ".transactions", 20);
  await caption(page, 7, "Filter transactions & export to CSV",
    "Filter by type, category, and date. Export CSV downloads exactly what's shown.");
  await choose(page, page.locator("#filter-type"), "expense");
  await choose(page, page.locator("#filter-category"), "Groceries");
  await pointAt(page, page.locator("#transaction-count"), 1300);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click(page, page.locator("#export-csv")),
  ]);
  const csvPath = path.join(DOWNLOADS, download.suggestedFilename());
  await download.saveAs(csvPath);
  const csvLines = fs.readFileSync(csvPath, "utf8").replace(/^﻿/, "").trim().split(/\r\n/);
  const preview = [...csvLines.slice(0, 7), csvLines.length > 7 ? `… ${csvLines.length - 7} more rows` : ""]
    .filter(Boolean).join("\n");
  await page.evaluate(([name, rows, body]) => window.__demo.panel(`Downloaded: ${name}`, rows, body),
    [download.suggestedFilename(), `${csvLines.length - 1} filtered transactions · opens in Excel or Google Sheets`, preview]);
  await sleep(5000);
  await page.evaluate(() => window.__demo.hidePanel());
  await sleep(400);
  await click(page, page.locator("#filter-clear"));
  await sleep(600);

  // 8. Persistence
  mark("8 persistence");
  await caption(page, 8, "Saved automatically with localStorage",
    "Refreshing the page keeps every transaction, budget, and goal. No account or server needed.");
  await sleep(1600);
  await page.reload();
  await recorder.restart();
  await page.evaluate(([x, y]) => window.__demo.cursor(x, y, 0), [cursor.x, cursor.y]);
  await caption(page, 8, "Saved automatically with localStorage",
    "Refreshing the page keeps every transaction, budget, and goal. No account or server needed.");
  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await sleep(500);
  await pointAt(page, page.locator("#total-balance"), 900);
  await pointAt(page, page.locator(".transaction-item").first(), 2000);

  // Closing card
  mark("closing card");
  await page.evaluate(() => window.__demo.hideCaption());
  await page.evaluate(() => window.__demo.card(`
    <div class="badge">Try it yourself</div>
    <h1>Personal Finance Tracker</h1>
    <div class="url">zahmed2-3.github.io/personal-finance-tracker</div>
    <p class="small">Source code: github.com/zahmed2-3/personal-finance-tracker</p>
    <p class="small">TCSS 490 · Artifact 5</p>`));
  await sleep(5500);
  mark("end");

  const frames = await recorder.stop();
  await browser.close();
  fs.rmSync(DOWNLOADS, { recursive: true, force: true });
  console.log(`Wrote ${OUTPUT} (${frames} frames, ~${(frames / FPS).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
