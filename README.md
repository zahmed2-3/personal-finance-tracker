# Personal Finance Tracker

A simple, browser-based personal finance tracker built with HTML, CSS, and JavaScript for TCSS 490 (Artifact 5 — Moonshot Project).

## What It Does

The finished app will let you:

- Track your **income and expenses**
- Set a **monthly budget** and see how much you have left
- View **spending charts** by category and over time
- Create **savings goals** and track your progress
- **Keep your data between visits** — everything is saved in your browser with `localStorage`

No account, server, paid API, or bank connection is needed. Your data never leaves your device.

> **Status:** Week 3 of 5. Features are added week by week (see [PLAN.md](PLAN.md)).
>
> **Working now:**
> - Add and delete income/expense transactions with live totals
> - Set a monthly budget with a progress bar and warnings at 80% and 100%
> - Spending-by-category chart (this month or all time)
> - Everything is saved between visits
>
> **Still placeholders:** savings goals and the monthly trend chart.

## Using the App

1. **Add a transaction:** choose Expense or Income, enter the amount, date, category, and an optional description, then click **Add Transaction**.
2. **Delete a transaction:** click **✕** next to it in Transaction History and confirm.
3. **Set a budget:** click **Set Budget** in the Monthly Budget card and enter your monthly spending limit. Only this month's expenses count toward it. Click **Edit Budget** to change it, or enter `0` to remove it.
4. **View spending:** the Spending by Category chart updates automatically. Use **This Month / All Time** to switch periods, and hover over or tap a bar for details.

To clear all data, open your browser's DevTools console and run `localStorage.clear()`, then refresh.

## How to Run

**Option 1 — Open directly**
1. Download or clone this repository.
2. Double-click `index.html` (or drag it into a browser window).

**Option 2 — Local server (recommended for development)**
- In VS Code, install the **Live Server** extension, right-click `index.html`, and choose **Open with Live Server**, or
- Run `npx serve .` in the project folder and open the URL it prints.

## Project Files

| File | Purpose |
|------|---------|
| `index.html` | Dashboard page structure |
| `style.css` | Responsive styles |
| `script.js` | App logic and `localStorage` handling |
| `PLAN.md` | Goals, features, and five-week plan |
| `LOG.md` | Weekly progress log |
| `CLAUDE.md` | Instructions for Claude Code |

## Tech

- HTML5, CSS3 (Grid, Flexbox, custom properties), vanilla JavaScript (ES6+)
- `localStorage` for persistence
