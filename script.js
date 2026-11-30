/**
 * Personal Finance Tracker — main script
 * Week 2: add/delete transactions, totals, and localStorage persistence.
 * Week 3: monthly budget with warnings, spending-by-category chart.
 * Savings goals come in Week 4 (see PLAN.md).
 */

// ===== Constants =====
const STORAGE_KEY = "financeTracker.v1";
const MAX_AMOUNT = 1_000_000_000;
const MAX_DESCRIPTION_LENGTH = 100;
const BUDGET_WARNING_PERCENT = 80; // warn once this much of the budget is used

const CATEGORIES = {
  expense: ["Food & Dining", "Groceries", "Housing", "Transportation", "Utilities",
            "Entertainment", "Shopping", "Health", "Education", "Other"],
  income: ["Salary", "Freelance", "Gifts", "Refunds", "Investments", "Other"],
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

// ===== State =====
// All app data lives here and is saved to localStorage as one object.
const defaultState = () => ({
  transactions: [], // { id, type: "income" | "expense", amount, category, date, description, createdAt }
  budget: { monthlyLimit: 0 },
  goals: [],        // { id, name, target, saved }
});

let state = loadState();

// ===== Storage helpers =====
function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaultState();

    const parsed = JSON.parse(saved);
    const merged = { ...defaultState(), ...parsed };
    // Drop anything malformed so one bad entry can't break the whole page.
    merged.transactions = Array.isArray(parsed.transactions)
      ? parsed.transactions.filter(isValidTransaction)
      : [];
    const limit = parsed.budget && parsed.budget.monthlyLimit;
    merged.budget = {
      monthlyLimit: Number.isFinite(limit) && limit >= 0 && limit <= MAX_AMOUNT ? limit : 0,
    };
    return merged;
  } catch (error) {
    // Missing, blocked, or corrupted storage: start fresh rather than crash.
    console.warn("Could not load saved data:", error);
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn("Could not save data:", error);
    return false;
  }
}

function isValidTransaction(t) {
  return (
    t !== null &&
    typeof t === "object" &&
    typeof t.id === "string" &&
    (t.type === "income" || t.type === "expense") &&
    Number.isFinite(t.amount) &&
    t.amount > 0 &&
    typeof t.category === "string" &&
    isValidDateString(t.date)
  );
}

// ===== Utilities =====
function formatCurrency(amount) {
  return currencyFormatter.format(amount);
}

// Money math is done in whole cents to avoid floating-point errors (0.1 + 0.2 !== 0.3).
function toCents(amount) {
  return Math.round(amount * 100);
}

// "YYYY-MM" for the current month, used to match transaction dates.
function currentMonthKey() {
  return todayString().slice(0, 7);
}

function currentMonthName() {
  return new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Rounds down so we never claim "100%" before the budget is actually reached.
function formatPercent(percent) {
  return `${Math.floor(percent)}%`;
}

function generateId() {
  if (window.crypto && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// Today's date as "YYYY-MM-DD" in the user's local time zone
// (toISOString() would use UTC and can be off by a day in the evening).
function todayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  // Rejects impossible dates like 2026-02-30, which Date would roll over.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

// Parse "YYYY-MM-DD" as a local date so it displays on the right day.
function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ===== Data functions =====
function addTransaction({ type, amount, category, date, description }) {
  state.transactions.push({
    id: generateId(),
    type,
    amount,
    category,
    date,
    description,
    createdAt: Date.now(),
  });
  return saveState();
}

function deleteTransaction(id) {
  state.transactions = state.transactions.filter((t) => t.id !== id);
  return saveState();
}

// Newest date first; same-day entries show the most recently added first.
// The array is stored in the order entries were added, so reversing it and
// then doing a stable sort by date keeps that newest-first order within a day.
function getSortedTransactions() {
  return [...state.transactions].reverse().sort((a, b) => b.date.localeCompare(a.date));
}

function getTotals() {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of state.transactions) {
    const cents = toCents(t.amount);
    if (t.type === "income") incomeCents += cents;
    else expenseCents += cents;
  }
  return {
    income: incomeCents / 100,
    expenses: expenseCents / 100,
    balance: (incomeCents - expenseCents) / 100,
  };
}

function setMonthlyBudget(amount) {
  state.budget.monthlyLimit = amount;
  return saveState();
}

// Returns null when no budget is set; otherwise spending vs. the limit
// for the current month, plus a level: "ok" | "warning" | "reached" | "over".
function getBudgetStatus() {
  const limitCents = toCents(state.budget.monthlyLimit);
  if (limitCents <= 0) return null;

  const month = currentMonthKey();
  let spentCents = 0;
  for (const t of state.transactions) {
    if (t.type === "expense" && t.date.startsWith(month)) spentCents += toCents(t.amount);
  }

  const remainingCents = limitCents - spentCents;
  const percent = (spentCents / limitCents) * 100;
  let level = "ok";
  if (remainingCents < 0) level = "over";
  else if (remainingCents === 0) level = "reached";
  else if (percent >= BUDGET_WARNING_PERCENT) level = "warning";

  return {
    limit: limitCents / 100,
    spent: spentCents / 100,
    remaining: remainingCents / 100,
    percent,
    level,
  };
}

// Expense totals per category, largest first.
// period: "month" (current month only) or "all".
function getCategoryTotals(period) {
  const month = currentMonthKey();
  const byCategory = new Map();
  for (const t of state.transactions) {
    if (t.type !== "expense") continue;
    if (period === "month" && !t.date.startsWith(month)) continue;
    const entry = byCategory.get(t.category) || { category: t.category, cents: 0, count: 0 };
    entry.cents += toCents(t.amount);
    entry.count += 1;
    byCategory.set(t.category, entry);
  }
  return [...byCategory.values()]
    .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category))
    .map(({ category, cents, count }) => ({ category, total: cents / 100, count }));
}

// ===== Form handling =====
function getSelectedType() {
  return document.querySelector('input[name="type"]:checked').value;
}

function populateCategories(type) {
  const select = document.getElementById("category");
  select.replaceChildren();

  const placeholder = new Option("Select a category", "");
  placeholder.disabled = true;
  placeholder.selected = true;
  select.add(placeholder);

  for (const name of CATEGORIES[type]) {
    select.add(new Option(name, name));
  }
}

// Shared money-input check for the transaction and budget forms.
// Returns { value, error } — error is "" when the input is valid.
function parseAmount(raw, { allowZero = false } = {}) {
  const text = raw.trim();
  const value = Number(text);
  let error = "";
  if (text === "") {
    error = "Please enter an amount.";
  } else if (!/^(\d+\.?\d*|\.\d+)$/.test(text) || (allowZero ? value < 0 : value <= 0)) {
    // Plain digits only: rejects negatives, "1e3", etc.
    error = allowZero
      ? "Amount must be 0 or a positive number."
      : "Amount must be a number greater than 0.";
  } else if (/\.\d{3,}$/.test(text)) {
    error = "Use at most 2 decimal places.";
  } else if (value > MAX_AMOUNT) {
    error = "Amount is too large.";
  }
  return { value: error ? 0 : toCents(value) / 100, error };
}

// Returns { values, errors }. errors maps field id -> message.
function validateForm(form) {
  const type = getSelectedType();
  const category = form.category.value;
  const date = form.date.value;
  const description = form.description.value.trim().slice(0, MAX_DESCRIPTION_LENGTH);
  const errors = {};

  const { value: amount, error: amountError } = parseAmount(form.amount.value);
  if (amountError) errors.amount = amountError;

  if (!CATEGORIES[type].includes(category)) {
    errors.category = "Please choose a category.";
  }

  if (!date) {
    errors.date = "Please choose a date.";
  } else if (!isValidDateString(date)) {
    errors.date = "Please enter a valid date.";
  }

  return {
    values: { type, amount, category, date, description },
    errors,
  };
}

function showErrors(errors) {
  for (const field of ["amount", "category", "date"]) {
    const input = document.getElementById(field);
    const message = errors[field] || "";
    document.getElementById(`${field}-error`).textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }
}

let statusTimer;
function showStatus(message, isError = false) {
  const status = document.getElementById("form-status");
  status.textContent = message;
  status.style.color = isError ? "var(--color-expense)" : "";
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = ""; }, 3000);
}

function handleFormSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const { values, errors } = validateForm(form);
  showErrors(errors);

  const firstError = Object.keys(errors)[0];
  if (firstError) {
    document.getElementById(firstError).focus();
    return;
  }

  const saved = addTransaction(values);
  render();

  // Reset for the next entry but keep the type and date — handy when
  // entering several transactions from the same day.
  form.amount.value = "";
  form.description.value = "";
  populateCategories(values.type);
  form.amount.focus();

  showStatus(
    saved
      ? `${values.type === "income" ? "Income" : "Expense"} of ${formatCurrency(values.amount)} added.`
      : "Added, but it couldn't be saved to this browser.",
    !saved
  );
}

function handleTypeChange() {
  populateCategories(getSelectedType());
  showErrors({});
}

// ----- Budget form -----
function openBudgetForm() {
  const form = document.getElementById("budget-form");
  const input = document.getElementById("budget-input");
  form.hidden = false;
  document.getElementById("budget-edit-btn").setAttribute("aria-expanded", "true");
  input.value = state.budget.monthlyLimit > 0 ? state.budget.monthlyLimit : "";
  setBudgetError("");
  input.focus();
}

function closeBudgetForm() {
  document.getElementById("budget-form").hidden = true;
  const editBtn = document.getElementById("budget-edit-btn");
  editBtn.setAttribute("aria-expanded", "false");
  setBudgetError("");
  editBtn.focus();
}

function setBudgetError(message) {
  document.getElementById("budget-input-error").textContent = message;
  document.getElementById("budget-input").setAttribute("aria-invalid", message ? "true" : "false");
}

function handleBudgetSubmit(event) {
  event.preventDefault();
  const input = document.getElementById("budget-input");
  const { value, error } = parseAmount(input.value, { allowZero: true });
  if (error) {
    setBudgetError(error);
    input.focus();
    return;
  }
  setMonthlyBudget(value);
  closeBudgetForm();
  render();
}

function handleBudgetKeydown(event) {
  if (event.key === "Escape") closeBudgetForm();
}

// ----- Chart period toggle -----
let chartPeriod = "month"; // "month" | "all"

function handlePeriodClick(event) {
  const button = event.target.closest(".segmented-btn");
  if (!button || button.dataset.period === chartPeriod) return;
  chartPeriod = button.dataset.period;
  document.querySelectorAll(".segmented-btn").forEach((btn) =>
    btn.setAttribute("aria-pressed", String(btn === button))
  );
  renderCharts();
}

// ----- Chart tooltip (hover on desktop, focus/tap on mobile & keyboard) -----
function showChartTooltip(row) {
  const tooltip = document.getElementById("chart-tooltip");
  const figure = document.getElementById("category-chart-figure");
  const { category, total, count, share } = row.dataset;

  const title = document.createElement("strong");
  title.textContent = category;
  const line1 = document.createElement("span");
  line1.textContent = `${formatCurrency(Number(total))} · ${share}% of spending`;
  const line2 = document.createElement("span");
  line2.textContent = ` · ${count} ${count === "1" ? "transaction" : "transactions"}`;
  tooltip.replaceChildren(title, line1, line2);
  tooltip.hidden = false;

  // Place above the row, kept inside the chart's width.
  const figRect = figure.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  const left = Math.min(
    Math.max(rowRect.left - figRect.left, 0),
    Math.max(figRect.width - tooltip.offsetWidth, 0)
  );
  let top = rowRect.top - figRect.top - tooltip.offsetHeight - 6;
  if (top < 0) top = rowRect.bottom - figRect.top + 6; // no room above: show below
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideChartTooltip() {
  document.getElementById("chart-tooltip").hidden = true;
}

function handleChartPointer(event) {
  const row = event.target.closest(".bar-row");
  if (row) showChartTooltip(row);
}

function handleChartLeave(event) {
  // On touch screens pointerout fires right after the tap; let focus handle it instead.
  if (event.pointerType === "touch") return;
  // Hide unless focus/pointer moved to another bar row.
  if (!event.relatedTarget || !event.relatedTarget.closest || !event.relatedTarget.closest(".bar-row")) {
    hideChartTooltip();
  }
}

function handleListClick(event) {
  const button = event.target.closest(".btn-delete");
  if (!button) return;

  const transaction = state.transactions.find((t) => t.id === button.dataset.id);
  if (!transaction) return;

  const label = transaction.description || transaction.category;
  if (!confirm(`Delete "${label}" (${formatCurrency(transaction.amount)})?`)) return;

  deleteTransaction(transaction.id);
  render();
}

// ===== Render functions =====
function renderHeader() {
  const monthEl = document.getElementById("current-month");
  monthEl.textContent = new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function renderSummary() {
  const { income, expenses, balance } = getTotals();
  const balanceEl = document.getElementById("total-balance");
  balanceEl.textContent = formatCurrency(balance);
  balanceEl.classList.toggle("negative", balance < 0);
  document.getElementById("total-income").textContent = formatCurrency(income);
  document.getElementById("total-expenses").textContent = formatCurrency(expenses);
}

const BUDGET_ALERTS = {
  ok:      { icon: "✓", text: (s) => `On track — you've used ${formatPercent(s.percent)} of your budget this month.` },
  warning: { icon: "⚠", text: (s) => `Heads up — you've used ${formatPercent(s.percent)} of your budget. Only ${formatCurrency(s.remaining)} left this month.` },
  reached: { icon: "⛔", text: () => "You've reached your monthly budget. Any more spending will put you over." },
  over:    { icon: "⛔", text: (s) => `You're over budget by ${formatCurrency(-s.remaining)} this month.` },
};

function renderBudget() {
  const status = getBudgetStatus();
  document.getElementById("budget-edit-btn").textContent = status ? "Edit Budget" : "Set Budget";
  document.getElementById("budget-empty").hidden = Boolean(status);
  document.getElementById("budget-details").hidden = !status;
  if (!status) return;

  document.getElementById("budget-spent").textContent = formatCurrency(status.spent);
  document.getElementById("budget-limit").textContent = formatCurrency(status.limit);

  document.getElementById("budget-remaining-label").textContent =
    status.level === "over" ? "Over Budget By" : "Remaining";
  const remainingEl = document.getElementById("budget-remaining");
  remainingEl.textContent = formatCurrency(Math.abs(status.remaining));
  remainingEl.className = `budget-remaining-value ${status.level}`;

  // The bar fills to 100% at most; the text and alert show the real percentage.
  const fill = Math.min(status.percent, 100);
  const bar = document.getElementById("budget-progress");
  bar.style.width = `${fill}%`;
  bar.className = `progress-bar ${status.level}`;
  const track = document.getElementById("budget-progress-track");
  track.setAttribute("aria-valuenow", String(Math.floor(fill)));
  track.setAttribute("aria-valuetext", `${formatPercent(status.percent)} of monthly budget used`);

  document.getElementById("budget-percent").textContent =
    `${formatPercent(status.percent)} used · ${currentMonthName()}`;

  const alert = BUDGET_ALERTS[status.level];
  const alertEl = document.getElementById("budget-alert");
  const icon = document.createElement("span");
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = alert.icon;
  const text = document.createElement("span");
  text.textContent = alert.text(status);
  alertEl.replaceChildren(icon, text);
  alertEl.className = `budget-alert ${status.level}`;
}

function createTransactionItem(t) {
  // Built with textContent (not innerHTML) so user text can't inject HTML.
  const li = document.createElement("li");
  li.className = "transaction-item";

  const details = document.createElement("div");
  details.className = "transaction-details";

  const title = document.createElement("p");
  title.className = "transaction-title";
  title.textContent = t.description || t.category;

  const meta = document.createElement("p");
  meta.className = "transaction-meta";
  meta.textContent = `${t.category} · ${formatDate(t.date)}`;

  details.append(title, meta);

  const amount = document.createElement("span");
  amount.className = `transaction-amount ${t.type}`;
  amount.textContent = `${t.type === "income" ? "+" : "−"}${formatCurrency(t.amount)}`;

  const del = document.createElement("button");
  del.type = "button";
  del.className = "btn-delete";
  del.dataset.id = t.id;
  del.setAttribute("aria-label", `Delete ${title.textContent}, ${formatCurrency(t.amount)}`);
  del.textContent = "✕";

  li.append(details, amount, del);
  return li;
}

function renderTransactions() {
  const list = document.getElementById("transaction-list");
  const sorted = getSortedTransactions();

  list.replaceChildren(...sorted.map(createTransactionItem));
  document.getElementById("transactions-empty").hidden = sorted.length > 0;
  document.getElementById("transaction-count").textContent =
    `${sorted.length} ${sorted.length === 1 ? "entry" : "entries"}`;
}

function renderGoals() {
  // TODO (Week 4): list savings goals with progress bars.
}

function createBarRow({ category, total, count }, maxTotal, grandTotal) {
  const share = ((total / grandTotal) * 100).toFixed(1);

  const li = document.createElement("li");
  li.className = "bar-row";
  li.tabIndex = 0; // focusable so keyboard and touch users get the tooltip too
  li.dataset.category = category;
  li.dataset.total = String(total);
  li.dataset.count = String(count);
  li.dataset.share = share;
  li.setAttribute(
    "aria-label",
    `${category}: ${formatCurrency(total)}, ${share}% of spending, ${count} ${count === 1 ? "transaction" : "transactions"}`
  );

  const label = document.createElement("span");
  label.className = "bar-label";
  label.textContent = category;

  const value = document.createElement("span");
  value.className = "bar-value";
  value.textContent = formatCurrency(total);
  const pct = document.createElement("span");
  pct.className = "bar-percent";
  pct.textContent = `${Math.round(Number(share))}%`;
  value.append(pct);

  const track = document.createElement("span");
  track.className = "bar-track";
  const fill = document.createElement("span");
  fill.className = "bar-fill";
  // Longest bar = largest category, so differences are easy to compare.
  fill.style.width = `${(total / maxTotal) * 100}%`;
  track.append(fill);

  li.append(label, value, track);
  return li;
}

function renderCharts() {
  const data = getCategoryTotals(chartPeriod);
  const list = document.getElementById("category-chart");
  const empty = document.getElementById("chart-empty");
  const summary = document.getElementById("chart-summary");
  const periodText = chartPeriod === "month" ? `in ${currentMonthName()}` : "all time";
  hideChartTooltip();

  if (data.length === 0) {
    list.replaceChildren();
    summary.textContent = "";
    empty.textContent = chartPeriod === "month"
      ? `No expenses in ${currentMonthName()} yet.`
      : "No expenses yet. Add one to see your spending by category.";
    empty.hidden = false;
    return;
  }

  const grandTotal = data.reduce((sum, d) => sum + toCents(d.total), 0) / 100;
  empty.hidden = true;
  summary.textContent =
    `${formatCurrency(grandTotal)} spent ${periodText} across ${data.length} ${data.length === 1 ? "category" : "categories"}`;
  list.replaceChildren(...data.map((d) => createBarRow(d, data[0].total, grandTotal)));
}

function render() {
  renderHeader();
  renderSummary();
  renderBudget();
  renderTransactions();
  renderGoals();
  renderCharts();
}

// ===== Event handlers =====
function setupEventListeners() {
  document.getElementById("transaction-form").addEventListener("submit", handleFormSubmit);
  document.querySelectorAll('input[name="type"]').forEach((radio) =>
    radio.addEventListener("change", handleTypeChange)
  );
  document.getElementById("transaction-list").addEventListener("click", handleListClick);

  // Budget
  document.getElementById("budget-edit-btn").addEventListener("click", () => {
    const form = document.getElementById("budget-form");
    form.hidden ? openBudgetForm() : closeBudgetForm();
  });
  document.getElementById("budget-cancel-btn").addEventListener("click", closeBudgetForm);
  document.getElementById("budget-form").addEventListener("submit", handleBudgetSubmit);
  document.getElementById("budget-input").addEventListener("keydown", handleBudgetKeydown);

  // Charts
  document.querySelector(".segmented").addEventListener("click", handlePeriodClick);
  const chart = document.getElementById("category-chart");
  chart.addEventListener("pointerover", handleChartPointer);
  chart.addEventListener("focusin", handleChartPointer);
  chart.addEventListener("pointerout", handleChartLeave);
  chart.addEventListener("focusout", handleChartLeave);

  // Pick up changes made in another tab of the same site.
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      state = loadState();
      render();
    }
  });
}

// ===== Init =====
function init() {
  populateCategories(getSelectedType());
  document.getElementById("date").value = todayString();
  setupEventListeners();
  render();
}

document.addEventListener("DOMContentLoaded", init);
