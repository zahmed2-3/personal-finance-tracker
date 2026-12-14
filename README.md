# Personal Finance Tracker

A browser-based personal finance tracker built with plain HTML, CSS, and JavaScript for TCSS 490 (Artifact 5 — Moonshot Project).

Track income and expenses, set a monthly budget, see where your money goes, and save toward goals. Everything is stored in your browser with `localStorage`, so there's no account, no server, no paid API, and no bank connection. Your data never leaves your device.

**Live site:** https://zahmed2-3.github.io/personal-finance-tracker/

**Demo video (89 s, captioned):** https://zahmed2-3.github.io/personal-finance-tracker/demo/demo.mp4. See [demo/README.md](demo/README.md) for what it covers and how it was made.

## Features

| Feature | What it does |
|---|---|
| **Transactions** | Add, edit, and delete income and expenses with amount, category, date, and description. Inputs are validated with clear error messages. |
| **Summary** | Total balance, income, and expenses update instantly. A negative balance turns red. |
| **Filters** | Filter the history by type, category, and date range. Shows "3 of 12 entries" while filtering. |
| **CSV export** | Download the transactions you're currently viewing as a CSV file that opens in Excel or Google Sheets. |
| **Monthly budget** | Set a spending limit for the month and see what's left, with a progress bar and warnings at 80% and 100%. |
| **Spending charts** | Spending by category (this month or all time) and a 6-month spending trend. Hover or tap a bar for details. |
| **Savings goals** | Create goals with a target, add money over time, and track progress until the goal is reached. |
| **Saved automatically** | All data is saved in `localStorage` and is still there when you come back. |
| **Mobile-friendly** | Works on phones, tablets, and desktops. |
| **Accessible** | Keyboard-friendly, labeled form fields, screen-reader text for charts and progress bars, and status shown with icons and text rather than color alone. |

## How to Run

**Option 1: Open directly**
1. Download or clone this repository.
2. Double-click `index.html` (or drag it into a browser window).

**Option 2: Local server**
- In VS Code, install the **Live Server** extension, right-click `index.html`, and choose **Open with Live Server**, or
- Run `npx serve .` in the project folder and open the URL it prints.

No install or build step is needed.

## Using the App

1. **Add a transaction:** choose Expense or Income, enter the amount, date, category, and an optional description, then click **Add Transaction**.
2. **Edit a transaction:** click **✎** next to it. The form switches to "Edit Transaction". Change anything and click **Save Changes**, or **Cancel** (or press Esc) to discard.
3. **Delete a transaction:** click **✕** next to it and confirm.
4. **Filter the history:** use the Type, Category, From, and To fields above the list. Click **Clear filters** to show everything again.
5. **Export to CSV:** click **Export CSV**. It exports the transactions currently shown, so apply filters first to export a subset. Expenses are negative in the Amount column so the column can be summed.
6. **Set a budget:** click **Set Budget** and enter your monthly spending limit. Only this month's expenses count toward it. Click **Edit Budget** to change it, or enter `0` to remove it.
7. **Savings goals:** click **+ New Goal**, give it a name and target, then use **+ Add Money** as you save. Goals are tracked separately from your transaction balance.
8. **Charts:** use **This Month / All Time** on the category chart. Hover over a bar, or tap it on a phone, to see details.

To clear all data, open your browser's DevTools console and run `localStorage.clear()`, then refresh.

## Deploying to GitHub Pages

The site is ready for GitHub Pages as-is: it's static files only, all paths are relative, and there's a `.nojekyll` file so GitHub serves the files without processing them.

1. Push the project to GitHub.
2. On GitHub, open the repository's **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. After a minute or two the site is live at `https://<your-username>.github.io/personal-finance-tracker/`.

Each GitHub Pages visitor gets their own private data in their own browser. Nothing is shared between users or uploaded.

## Project Files

| File | Purpose |
|------|---------|
| `index.html` | Page structure for the dashboard |
| `style.css` | Responsive styles (mobile-first, CSS variables) |
| `script.js` | App logic: state, `localStorage`, validation, rendering, events |
| `favicon.svg` | Browser tab icon |
| `.nojekyll` | Tells GitHub Pages to serve the files as-is |
| `demo/demo.mp4` | Captioned demo video |
| `demo/record-demo.js` | Playwright + ffmpeg script that generates the demo video |
| `PLAN.md` | Goals, features, and five-week plan |
| `LOG.md` | Development log for each week |
| `CLAUDE.md` | Instructions for Claude Code |

## Tech

- HTML5, CSS3 (Grid, Flexbox, custom properties), vanilla JavaScript (ES2020+)
- `localStorage` for persistence
- Charts drawn with HTML/CSS, with no chart library and no external requests
- Works in current versions of Chrome, Edge, Firefox, and Safari

## Limitations

- Data lives in one browser on one device. Clearing site data or switching browsers starts fresh, so use **Export CSV** to keep a copy.
- Single currency (USD).
- CSV import isn't supported (export only).
