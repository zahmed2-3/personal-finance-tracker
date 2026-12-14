# Development Log

## Week 1 — Project Setup (2026-11-15)

### Goal
Set up the project structure, documentation, and a static dashboard layout. No real functionality yet.

### Completed
- **PLAN.md** — project goal, constraints, feature list, five-week plan, and success criteria
- **CLAUDE.md** — instructions for Claude Code, project structure, coding guidelines, planned data model
- **README.md** — project description and how to run it
- **LOG.md** — this log
- **index.html** — dashboard layout with placeholders for:
  - Total balance, income, and expenses (summary cards)
  - Monthly budget (progress bar)
  - Recent transactions (list + disabled "Add" button)
  - Savings goals (sample goal + disabled "New Goal" button)
  - Spending charts (two chart placeholders)
- **style.css** — modern, responsive layout using CSS variables, CSS Grid, and card components; adapts from one column on phones to a multi-column grid on desktop
- **script.js** — basic structure: `state` object, `loadState`/`saveState` helpers for `localStorage`, currency formatter, and stub render functions

### Decisions
- No frameworks or build tools — open `index.html` directly
- Single `state` object saved to `localStorage` under the key `financeTracker.v1`
- Placeholder buttons are disabled so it's clear they aren't functional yet

### Next Steps (Week 2)
- Build the add-transaction form with validation
- Save/load transactions with `localStorage`
- Calculate and display real totals
- Render and delete transactions

---

## Week 2 — Transactions & Persistence (2026-11-22)

### Goal
Let users add and delete income/expense transactions, see live totals, and keep their data after refreshing.

### Completed
- **Add Transaction form** (`index.html`, `script.js`)
  - Expense/Income toggle; the category list switches to match the selected type
  - Inputs for amount, date (defaults to today), category, and optional description (max 100 characters)
  - Validation with inline error messages: amount required, greater than 0, at most 2 decimal places, no negatives or "1e3"-style input; category and date required; impossible dates (e.g. Feb 30) rejected
  - After adding, the amount and description clear but type and date stay, which makes entering several transactions faster; a short confirmation message appears
- **Transaction History**
  - Shows every entry, newest date first (entries on the same day show the most recently added first)
  - Each row shows description (or category if none), category, date, and a colored +/− amount
  - Entry count in the header; empty-state message when there are no transactions
  - Built with `textContent`, so HTML typed into a description is shown as text, not run
- **Automatic totals** — income, expenses, and balance update after every add/delete. Math is done in whole cents to avoid floating-point errors (0.10 + 0.20 shows $0.30). A negative balance shows in red.
- **localStorage persistence** — transactions save on every change and load on page start. Corrupted JSON or malformed entries are ignored instead of breaking the page. Changes made in another tab are picked up automatically.
- **Delete** — ✕ button on each row with a confirmation prompt
- **Mobile**
  - 44px-tall inputs and buttons for touch; 16px input text so iOS doesn't zoom in
  - Amount and date fields sit side by side on tablets, stacked on phones
  - Form appears right after the summary cards on phones (moved the Budget card below the history)
  - Desktop: form and history side by side; long histories scroll inside the card

### Testing
Wrote a headless-Chrome test page (not part of the project) that drives the real app in an iframe. **46/46 checks passed**, covering:
- Empty initial state and today's date as the default
- Every validation error, and that invalid input doesn't add a transaction
- Adding income and expenses, correct totals (including 0.1 + 0.2), category switching
- Sort order, date display, HTML-injection safety
- Data surviving a page reload, delete (confirm and cancel), delete surviving a reload
- Negative balance styling, recovery from corrupted storage, no JavaScript errors

Also checked screenshots at 390px (phone) and 1280px (desktop).

### Bugs Found & Fixed
- **Page wider than phone screens** — a long description (set to not wrap) stretched the grid column, making the page 730px wide on a 390px screen. Fixed by using `minmax(0, 1fr)` grid columns; verified no horizontal scrolling at 390px and 320px.
- **Same-day sort order** — entries added within the same millisecond could show oldest-first. Fixed by sorting on insertion order instead of timestamps.

### Next Steps (Week 3)
- Set and save a monthly budget; show spent vs. limit with a progress bar and warnings
- Spending charts: by category and monthly trend

---

## Week 3 — Monthly Budget & Spending Chart (2026-11-29)

### Goal
Let users set a monthly spending budget, see how much is left with clear warnings, and visualize spending by category, all updating automatically.

### Completed
- **Set / edit / remove a monthly budget**
  - "Set Budget" opens an inline form; the button changes to "Edit Budget" once a budget exists, and the form is pre-filled with the current amount
  - Same validation rules as transaction amounts (shared `parseAmount()` helper); entering 0 removes the budget
  - Cancel button and the Escape key close the form
- **Remaining budget display** — large "Remaining" figure, "$X spent of $Y", and "N% used · Month Year". When over budget the label changes to "Over Budget By" with the overage amount.
- **Budget progress bar** — green when on track, amber at 80%+, red at 100%+. The bar stops at 100% but the text shows the real percentage (e.g. 105%). Has `role="progressbar"` with ARIA values for screen readers.
- **Warnings** — status message with an icon and text, not just color:
  - ✓ On track (under 80%)
  - ⚠ Heads up, with the amount left (80–99%)
  - ⛔ Budget reached (exactly 100%)
  - ⛔ Over budget by $X
- **Only this month counts** — the budget compares against expenses dated in the current calendar month; income and older expenses are ignored.
- **Spending by Category chart**
  - Horizontal bar chart built with HTML/CSS (no chart library or CDN, so it works offline and is easy to explain)
  - Categories sorted largest first; the largest bar is full width so others compare against it; each row shows amount and % of spending
  - "This Month / All Time" toggle
  - Tooltip on hover (desktop) or focus/tap (keyboard and mobile) showing amount, share, and transaction count
  - Each row has an `aria-label` with the full details for screen readers; empty-state message when there are no expenses
- **localStorage** — the budget is saved in the existing `state.budget.monthlyLimit`. Invalid stored values (text, negatives) are treated as "no budget" instead of breaking the page.
- **Automatic updates** — adding or deleting a transaction re-renders the summary, budget, and chart together through the existing `render()` function.
- **Mobile** — 44px buttons in the budget form, section headers wrap on narrow screens, and chart columns use `minmax(0, 1fr)` (the Week 2 overflow fix) so long labels can't widen the page.

### Changed from the plan
- The **Monthly Trend** chart was not built this week (Week 3 focused on the category chart as requested). Its placeholder now says "Trend chart coming later."

### Testing
Extended the headless-Chrome test page (not part of the project). **107/107 checks passed**: all 46 Week 2 checks still pass, plus 61 new ones:
- Budget: open/cancel/Escape, every validation error, saving, ok → warning (80%) → reached (100%) → over states, bar capped at 100%, income and other-month expenses ignored, persistence after reload, delete updating the budget, editing (pre-filled), removing with 0, corrupted stored budget, float-safe math (0.10 + 0.20 against a $0.30 budget shows "reached", not "over")
- Chart: empty state, sort order, income/old expenses excluded from "This Month", proportional bar widths, percentages, summary text, All Time toggle and `aria-pressed`, live updates on add/delete, tooltip on focus/hover/blur, touch tap keeps the tooltip open, category names shown as text (no HTML injection)
- No JavaScript errors

Also checked screenshots at 390px (phone) and 1280px (desktop) in the warning state.

### Bugs Found & Fixed
- **Tooltip vanished on tap (touch screens)** — browsers fire `pointerout` immediately after a tap, which hid the tooltip right after showing it. Touch now relies on focus/blur instead.
- **Chart columns could overflow on small tablets** — same cause as the Week 2 phone bug; switched the chart grid to `minmax(0, 1fr)` columns.
- **Test harness gap** — the Week 2 tests only caught JavaScript errors from the first page load; errors are now tracked after every reload.

### Next Steps (Week 4)
- Savings goals: create, contribute to, and delete goals with progress bars
- Edit transactions and filter the history by month/category
- Accessibility pass
- Optional: monthly trend chart

---

## Weeks 4–5 — Final Features, Polish & Deployment Prep (2026-12-06)

### Goal
Finish every remaining planned feature before the December 7 presentation, polish the design (especially on phones), and get the site ready for GitHub Pages.

### Completed
- **Savings goals**
  - "+ New Goal" form with name (max 40 characters) and target amount; duplicate names are rejected (ignoring case and extra spaces)
  - "+ Add Money" opens a small inline form on each goal; amounts use the same validation as everywhere else
  - Progress bar, "$X of $Y", "N% saved · $Z to go"; when the target is reached the card turns green, shows "🎉 Goal reached!", and the Add Money button is removed
  - Delete with confirmation; summary line with total saved across all goals
  - Goals are tracked separately from the transaction balance (stated in the UI)
  - Esc closes either goal form; keyboard focus moves to a sensible place after each action
- **Edit transactions**
  - ✎ button on each row loads the entry into the existing form, which switches to "Edit Transaction / Save Changes" with a Cancel button and a highlighted border; the row being edited is highlighted too
  - Keeps the same id and created time, so the entry doesn't move or duplicate
  - Type, amount, category, date, and description can all change; the budget, totals, and both charts update immediately
  - Cancel or Esc discards changes; deleting the row being edited exits edit mode safely
  - On phones the page scrolls up to the form
- **Filters**: Type, Category, From date, and To date above the history
  - Category list narrows to match the chosen type and includes any custom categories found in saved data
  - Count shows "N of M entries" while filtering, plus a "Clear filters" button
  - A From date after the To date shows an error and the date range is ignored
  - Filters only change the list; totals, budget, and charts always use all data
- **CSV export**
  - Exports the transactions currently shown (respects filters); file name `transactions-YYYY-MM-DD.csv` (or `transactions-filtered-…`)
  - Columns: Date, Type, Category, Description, Amount (expenses negative so the column can be summed)
  - Handles commas, quotes, and line breaks in descriptions; cells starting with `=`, `+`, `-`, or `@` get a leading `'` so spreadsheets don't run them as formulas (CSV injection protection)
  - UTF-8 byte-order mark so Excel shows special characters correctly
- **Monthly Spending chart** (replaces the "coming later" placeholder): expenses for each of the last 6 months as columns, current month in bold, compact value labels ($1.4K), average per month, tooltip on hover/focus/tap; hidden with a message when there's no data
- **localStorage**: goals are saved in the existing `state.goals`; malformed goals are filtered out on load just like transactions
- **Design & mobile improvements**
  - New header with logo mark and tagline; month shown as a pill; favicon; refined cards, borders, and button hover/focus states
  - Desktop layout rebalanced: form and budget stacked beside the history (no empty gap), goals in a full-width row with cards side by side, charts side by side
  - Phones: transaction rows put edit/delete under the amount so descriptions get most of the width; filters in a 2×2 grid (one column under 380px); smaller padding and text on very small screens
  - "Skip to content" link, visible keyboard focus everywhere, `prefers-reduced-motion` support
- **GitHub Pages prep**: `.nojekyll`, `favicon.svg`, meta description and theme color, all paths relative; deployment steps added to the README
- **README.md** rewritten with a full feature list, usage guide, deployment steps, and known limitations

### Testing
Extended the headless-Chrome test page (not part of the project). **205/205 checks passed**:

| Area | Checks |
|---|---|
| Week 2 transactions (regression) | 45 |
| Week 3 budget (regression) | 39 |
| Week 3 category chart (regression) | 22 |
| Savings goals | 35 |
| Editing transactions | 22 |
| Filters | 17 |
| CSV export | 12 |
| Monthly trend chart + final error check | 13 |

Also checked:
- No horizontal scrolling at 320, 390, 700, and 1280px with every inline form open
- Screenshots at desktop and phone widths with realistic data

### Bugs Found & Fixed
- **Empty trend chart looked broken**: with no data it showed six "$0" stubs over a large blank area. Now it's hidden with a message until there's data.
- **Unbalanced desktop layout**: the short form card left a large empty gap beside the tall history. Rearranged the grid (form + budget on the left, goals full width).
- **Filters wrapped awkwardly**: the "To" date dropped onto its own line on desktop. Switched to a fixed 2×2 grid.
- **Cramped phone rows**: adding the edit button squeezed descriptions to about 40% of the row. Stacked the buttons under the amount on narrow screens.
- **Category dropdown reset**: the placeholder relied on `select.value = ""` matching a disabled option. It's now selected explicitly.

### Not Done / Possible Future Work
- Dark mode, CSV import, multiple currencies, recurring transactions

---

## Final Demo Video (2026-12-13)

### Goal
Produce a captioned 60–120 second MP4 demo for the Artifact 5 portfolio, generated by a script committed to the repo.

### Completed
- **`demo/record-demo.js`**: a Playwright script that drives the real app in headless Chrome and pipes Chrome's screencast frames into ffmpeg
  - Fictional sample data (a student's last six months: campus job paycheck, rent, groceries, and so on), with dates relative to the recording day
  - Eight captioned scenes: overview, adding transactions, editing, budget warnings (on track → warning → over budget), charts with tooltips, savings goals (create, add money, goal reached), filters with a CSV export preview, and persistence after a reload
  - Title and closing cards with the live-site link; a visible animated cursor with click ripples
  - Overlays are injected only while recording, so no app files changed
- **`demo/demo.mp4`**: 89.4 s, 1920×1080, H.264 High, 30 fps, `yuv420p`, 5.6 MB, `+faststart` for web playback
- `demo/README.md` (what's in the video and how to regenerate it), `demo/package.json` (Playwright pinned to 1.49.1), and a `.gitignore` for `node_modules`
- Linked the video from the main README

### Verification
- `ffprobe`: duration 89.37 s; h264 1920×1080, 30 fps, yuv420p (TV range)
- Full decode with `ffmpeg -f null`: no errors
- Reviewed extracted frames from every scene: captions readable, nothing important hidden behind them

### Issues Fixed While Making the Video
- Chrome's screencast keeps running across a page reload, so restarting it threw "already active". It now only restarts if it actually stopped.
- The first encode was full-range `yuvj420p`, which some players show with the wrong contrast. It's now converted to standard `yuv420p` TV range.
- The cursor showed on top of the title and closing cards; it's now hidden there.
