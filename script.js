/**
 * Personal Finance Tracker — main script
 *
 * Week 2: add/delete transactions, totals, localStorage persistence.
 * Week 3: monthly budget with warnings, spending-by-category chart.
 * Final:  savings goals, editing, filters, CSV export, monthly trend chart.
 *
 * Structure: data functions change `state` and save it; render functions
 * read `state` and update the page; event handlers connect the two.
 */

// ===== Constants =====
const STORAGE_KEY = "financeTracker.v1";
const MAX_AMOUNT = 1_000_000_000;
const MAX_DESCRIPTION_LENGTH = 100;
const MAX_GOAL_NAME_LENGTH = 40;
const BUDGET_WARNING_PERCENT = 80; // warn once this much of the budget is used
const TREND_MONTHS = 6;

const CATEGORIES = {
  expense: ["Food & Dining", "Groceries", "Housing", "Transportation", "Utilities",
            "Entertainment", "Shopping", "Health", "Education", "Other"],
  income: ["Salary", "Freelance", "Gifts", "Refunds", "Investments", "Other"],
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

// Short labels like "$1.4K" for chart columns
const compactCurrencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

// ===== State =====
// All saved data lives here and is stored in localStorage as one object.
const defaultState = () => ({
  transactions: [], // { id, type: "income" | "expense", amount, category, date, description, createdAt }
  budget: { monthlyLimit: 0 },
  goals: [],        // { id, name, target, saved, createdAt }
});

let state = loadState();

// Screen-only state (not saved): what's being edited, filters, etc.
const ui = {
  editingId: null,      // id of the transaction loaded into the form
  chartPeriod: "month", // "month" | "all"
  openGoalId: null,     // goal whose "Add Money" form is open
  filters: { type: "all", category: "all", from: "", to: "" },
};

// ===== Storage helpers =====
function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaultState();

    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return defaultState();

    // Keep only well-formed data so one bad entry can't break the whole page.
    const limit = parsed.budget && parsed.budget.monthlyLimit;
    return {
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions.filter(isValidTransaction)
        : [],
      budget: {
        monthlyLimit: Number.isFinite(limit) && limit >= 0 && limit <= MAX_AMOUNT ? limit : 0,
      },
      goals: Array.isArray(parsed.goals) ? parsed.goals.filter(isValidGoal) : [],
    };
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

function isValidGoal(g) {
  return (
    g !== null &&
    typeof g === "object" &&
    typeof g.id === "string" &&
    typeof g.name === "string" &&
    g.name.trim() !== "" &&
    Number.isFinite(g.target) &&
    g.target > 0 &&
    Number.isFinite(g.saved) &&
    g.saved >= 0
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

function plural(count, word, pluralWord = `${word}s`) {
  return `${count} ${count === 1 ? word : pluralWord}`;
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

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// ===== Data functions: transactions =====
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

function updateTransaction(id, { type, amount, category, date, description }) {
  const transaction = state.transactions.find((t) => t.id === id);
  if (!transaction) return false;
  // id and createdAt stay the same, so the entry keeps its place in the list.
  Object.assign(transaction, { type, amount, category, date, description });
  return saveState();
}

function deleteTransaction(id) {
  state.transactions = state.transactions.filter((t) => t.id !== id);
  return saveState();
}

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

// ===== Data functions: filters =====
function hasActiveFilters() {
  const { type, category, from, to } = ui.filters;
  return type !== "all" || category !== "all" || from !== "" || to !== "";
}

function isDateRangeValid() {
  const { from, to } = ui.filters;
  return !(from && to && from > to);
}

function getFilteredTransactions() {
  const { type, category, from, to } = ui.filters;
  // An impossible range (From after To) is ignored and flagged in the UI.
  const useDates = isDateRangeValid();
  return getSortedTransactions().filter((t) =>
    (type === "all" || t.type === type) &&
    (category === "all" || t.category === category) &&
    (!useDates || ((!from || t.date >= from) && (!to || t.date <= to)))
  );
}

// Categories for the filter dropdown: the built-in list for the chosen type,
// plus any other category that appears in saved data.
function getFilterCategories() {
  const type = ui.filters.type;
  const names = new Set(type === "all" ? [...CATEGORIES.expense, ...CATEGORIES.income] : CATEGORIES[type]);
  for (const t of state.transactions) {
    if (type === "all" || t.type === type) names.add(t.category);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

// ===== Data functions: CSV export =====
function csvField(value) {
  let text = String(value);
  // A cell starting with = + - @ could run as a formula in Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(transactions) {
  const lines = [["Date", "Type", "Category", "Description", "Amount"].join(",")];
  for (const t of transactions) {
    // Expenses are negative so the Amount column can be summed in a spreadsheet.
    const signedCents = t.type === "expense" ? -toCents(t.amount) : toCents(t.amount);
    lines.push([
      t.date,
      t.type === "income" ? "Income" : "Expense",
      csvField(t.category),
      csvField(t.description || ""),
      (signedCents / 100).toFixed(2),
    ].join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

function downloadFile(filename, content, mimeType) {
  // The BOM (﻿) makes Excel read the file as UTF-8 (so "·" or "é" look right).
  const blob = new Blob(["﻿", content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ===== Data functions: budget =====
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

// ===== Data functions: savings goals =====
function addGoal(name, target) {
  state.goals.push({ id: generateId(), name, target, saved: 0, createdAt: Date.now() });
  return saveState();
}

function contributeToGoal(id, amount) {
  const goal = state.goals.find((g) => g.id === id);
  if (!goal) return false;
  goal.saved = (toCents(goal.saved) + toCents(amount)) / 100;
  return saveState();
}

function deleteGoal(id) {
  state.goals = state.goals.filter((g) => g.id !== id);
  return saveState();
}

function getGoalProgress(goal) {
  const targetCents = toCents(goal.target);
  const savedCents = toCents(goal.saved);
  return {
    percent: (savedCents / targetCents) * 100,
    remaining: Math.max(targetCents - savedCents, 0) / 100,
    complete: savedCents >= targetCents,
  };
}

// ===== Data functions: charts =====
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

// Expense totals for each of the last N months (oldest first, current month last).
function getMonthlyTrend(months = TREND_MONTHS) {
  const now = new Date();
  const buckets = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      shortLabel: d.toLocaleDateString("en-US", { month: "short" }),
      fullLabel: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      cents: 0,
      count: 0,
    });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const t of state.transactions) {
    if (t.type !== "expense") continue;
    const bucket = byKey.get(t.date.slice(0, 7));
    if (bucket) {
      bucket.cents += toCents(t.amount);
      bucket.count += 1;
    }
  }
  return buckets.map(({ cents, ...rest }) => ({ ...rest, total: cents / 100 }));
}

// ===== Form helpers =====
function getSelectedType() {
  return document.querySelector('input[name="type"]:checked').value;
}

function populateCategories(type, selected = "") {
  const select = document.getElementById("category");
  select.replaceChildren();

  const placeholder = new Option("Select a category", "");
  placeholder.disabled = true;
  select.add(placeholder);

  for (const name of CATEGORIES[type]) {
    select.add(new Option(name, name));
  }
  if (CATEGORIES[type].includes(selected)) select.value = selected;
  else placeholder.selected = true;
}

// Shared money-input check for every amount field.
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

function setFieldError(inputId, errorId, message) {
  document.getElementById(errorId).textContent = message;
  document.getElementById(inputId).setAttribute("aria-invalid", message ? "true" : "false");
}

// Shows a short message in a status area, then clears it.
const statusTimers = {};
function showStatus(elementId, message, isError = false) {
  const status = document.getElementById(elementId);
  status.textContent = message;
  status.classList.toggle("error", isError);
  clearTimeout(statusTimers[elementId]);
  statusTimers[elementId] = setTimeout(() => { status.textContent = ""; }, 3500);
}

// ===== Transaction form (add + edit) =====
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
    setFieldError(field, `${field}-error`, errors[field] || "");
  }
}

function setFormMode(editing) {
  document.getElementById("form-title").textContent = editing ? "Edit Transaction" : "Add Transaction";
  document.getElementById("form-submit").textContent = editing ? "Save Changes" : "Add Transaction";
  document.getElementById("form-cancel").hidden = !editing;
  document.getElementById("transaction-form-card").classList.toggle("editing", editing);
}

function startEdit(id) {
  const transaction = state.transactions.find((t) => t.id === id);
  if (!transaction) return;

  const form = document.getElementById("transaction-form");
  ui.editingId = id;
  document.getElementById(`type-${transaction.type}`).checked = true;
  populateCategories(transaction.type, transaction.category);
  form.amount.value = transaction.amount.toFixed(2);
  form.date.value = transaction.date;
  form.description.value = transaction.description || "";
  showErrors({});
  setFormMode(true);
  renderTransactions(); // highlights the row being edited

  // On phones the form is far above the list, so bring it into view.
  document.getElementById("transaction-form-card").scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "start",
  });
  form.amount.focus({ preventScroll: true });
}

// Leaves edit mode and clears the form for a new entry.
function exitEditMode() {
  const form = document.getElementById("transaction-form");
  ui.editingId = null;
  setFormMode(false);
  form.amount.value = "";
  form.description.value = "";
  form.date.value = todayString();
  populateCategories(getSelectedType());
  showErrors({});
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

  if (ui.editingId) {
    const id = ui.editingId;
    if (!state.transactions.some((t) => t.id === id)) {
      exitEditMode();
      render();
      showStatus("form-status", "That transaction no longer exists.", true);
      return;
    }
    const saved = updateTransaction(id, values);
    exitEditMode();
    render();
    // Return focus to the edited row (if it's visible with the current filters).
    const editButton = document.querySelector(`.btn-edit[data-id="${CSS.escape(id)}"]`);
    (editButton || form.amount).focus();
    showStatus("form-status",
      saved ? "Changes saved." : "Saved here, but it couldn't be stored in this browser.", !saved);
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

  showStatus("form-status",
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

function handleFormKeydown(event) {
  if (event.key === "Escape" && ui.editingId) {
    const id = ui.editingId;
    exitEditMode();
    renderTransactions();
    const editButton = document.querySelector(`.btn-edit[data-id="${CSS.escape(id)}"]`);
    if (editButton) editButton.focus();
  }
}

function handleListClick(event) {
  const editButton = event.target.closest(".btn-edit");
  if (editButton) {
    startEdit(editButton.dataset.id);
    return;
  }

  const button = event.target.closest(".btn-delete");
  if (!button) return;

  const transaction = state.transactions.find((t) => t.id === button.dataset.id);
  if (!transaction) return;

  const label = transaction.description || transaction.category;
  if (!confirm(`Delete "${label}" (${formatCurrency(transaction.amount)})?`)) return;

  if (ui.editingId === transaction.id) exitEditMode();
  deleteTransaction(transaction.id);
  render();
}

// ===== Filters & export =====
function handleFilterChange() {
  ui.filters = {
    type: document.getElementById("filter-type").value,
    category: document.getElementById("filter-category").value,
    from: document.getElementById("filter-from").value,
    to: document.getElementById("filter-to").value,
  };
  renderFilterCategories(); // category list depends on the type filter
  ui.filters.category = document.getElementById("filter-category").value;
  renderTransactions();
}

function clearFilters() {
  ui.filters = { type: "all", category: "all", from: "", to: "" };
  document.getElementById("filter-type").value = "all";
  document.getElementById("filter-from").value = "";
  document.getElementById("filter-to").value = "";
  renderFilterCategories();
  renderTransactions();
  document.getElementById("filter-type").focus();
}

function handleExport() {
  const rows = getFilteredTransactions();
  if (rows.length === 0) return;
  const suffix = hasActiveFilters() ? "-filtered" : "";
  downloadFile(`transactions${suffix}-${todayString()}.csv`, buildCsv(rows), "text/csv;charset=utf-8");
  showStatus("form-status", `Exported ${plural(rows.length, "transaction")} to CSV.`);
}

// ===== Budget form =====
function openBudgetForm() {
  const input = document.getElementById("budget-input");
  document.getElementById("budget-form").hidden = false;
  document.getElementById("budget-edit-btn").setAttribute("aria-expanded", "true");
  input.value = state.budget.monthlyLimit > 0 ? state.budget.monthlyLimit : "";
  setFieldError("budget-input", "budget-input-error", "");
  input.focus();
}

function closeBudgetForm() {
  document.getElementById("budget-form").hidden = true;
  const editBtn = document.getElementById("budget-edit-btn");
  editBtn.setAttribute("aria-expanded", "false");
  setFieldError("budget-input", "budget-input-error", "");
  editBtn.focus();
}

function handleBudgetSubmit(event) {
  event.preventDefault();
  const input = document.getElementById("budget-input");
  const { value, error } = parseAmount(input.value, { allowZero: true });
  if (error) {
    setFieldError("budget-input", "budget-input-error", error);
    input.focus();
    return;
  }
  setMonthlyBudget(value);
  closeBudgetForm();
  render();
}

// ===== Savings goal forms =====
function openGoalForm() {
  document.getElementById("goal-form").hidden = false;
  document.getElementById("goal-new-btn").setAttribute("aria-expanded", "true");
  document.getElementById("goal-name").focus();
}

function closeGoalForm() {
  const form = document.getElementById("goal-form");
  form.hidden = true;
  form.reset();
  setFieldError("goal-name", "goal-name-error", "");
  setFieldError("goal-target", "goal-target-error", "");
  const newBtn = document.getElementById("goal-new-btn");
  newBtn.setAttribute("aria-expanded", "false");
  newBtn.focus();
}

function handleGoalSubmit(event) {
  event.preventDefault();
  const nameInput = document.getElementById("goal-name");
  const name = nameInput.value.trim().replace(/\s+/g, " ").slice(0, MAX_GOAL_NAME_LENGTH);
  const { value: target, error: targetError } = parseAmount(document.getElementById("goal-target").value);

  let nameError = "";
  if (!name) {
    nameError = "Please give your goal a name.";
  } else if (state.goals.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
    nameError = "You already have a goal with this name.";
  }

  setFieldError("goal-name", "goal-name-error", nameError);
  setFieldError("goal-target", "goal-target-error", targetError);
  if (nameError || targetError) {
    document.getElementById(nameError ? "goal-name" : "goal-target").focus();
    return;
  }

  const saved = addGoal(name, target);
  closeGoalForm();
  renderGoals();
  showStatus("goals-status",
    saved ? `Goal "${name}" created.` : "Created, but it couldn't be saved to this browser.", !saved);
}

function focusGoal(id, selector) {
  const item = document.querySelector(`.goal[data-id="${CSS.escape(id)}"]`);
  const target = item && (item.querySelector(selector) || item);
  if (target) target.focus();
}

function handleGoalListClick(event) {
  const item = event.target.closest(".goal");
  if (!item) return;
  const goal = state.goals.find((g) => g.id === item.dataset.id);
  if (!goal) return;

  if (event.target.closest(".goal-add-btn")) {
    ui.openGoalId = goal.id;
    renderGoals();
    focusGoal(goal.id, ".goal-contribute input");
  } else if (event.target.closest(".goal-contribute-cancel")) {
    ui.openGoalId = null;
    renderGoals();
    focusGoal(goal.id, ".goal-add-btn");
  } else if (event.target.closest(".goal-delete-btn")) {
    if (!confirm(`Delete the goal "${goal.name}"? Its saved progress will be lost.`)) return;
    if (ui.openGoalId === goal.id) ui.openGoalId = null;
    deleteGoal(goal.id);
    renderGoals();
    showStatus("goals-status", `Goal "${goal.name}" deleted.`);
    document.getElementById("goal-new-btn").focus();
  }
}

function handleGoalListSubmit(event) {
  const form = event.target.closest(".goal-contribute");
  if (!form) return;
  event.preventDefault();

  const goal = state.goals.find((g) => g.id === form.dataset.id);
  if (!goal) return;
  const input = form.querySelector("input");
  const errorEl = form.querySelector(".field-error");
  const { value, error } = parseAmount(input.value);
  if (error) {
    errorEl.textContent = error;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }

  const wasComplete = getGoalProgress(goal).complete;
  const saved = contributeToGoal(goal.id, value);
  ui.openGoalId = null;
  renderGoals();

  const nowComplete = getGoalProgress(goal).complete;
  let message = `Added ${formatCurrency(value)} to "${goal.name}".`;
  if (!wasComplete && nowComplete) message = `🎉 You reached your "${goal.name}" goal!`;
  if (!saved) message = "Added, but it couldn't be saved to this browser.";
  showStatus("goals-status", message, !saved);
  focusGoal(goal.id, ".goal-add-btn");
}

function handleGoalListKeydown(event) {
  if (event.key !== "Escape") return;
  const form = event.target.closest(".goal-contribute");
  if (!form) return;
  ui.openGoalId = null;
  renderGoals();
  focusGoal(form.dataset.id, ".goal-add-btn");
}

// ===== Chart controls & tooltips =====
function handlePeriodClick(event) {
  const button = event.target.closest(".segmented-btn");
  if (!button || button.dataset.period === ui.chartPeriod) return;
  ui.chartPeriod = button.dataset.period;
  document.querySelectorAll(".segmented-btn").forEach((btn) =>
    btn.setAttribute("aria-pressed", String(btn === button))
  );
  renderCharts();
}

// Tooltip text comes from data-tip-title / data-tip-detail on each chart item.
function showTooltip(tooltip, figure, item) {
  const title = document.createElement("strong");
  title.textContent = item.dataset.tipTitle;
  const detail = document.createElement("span");
  detail.textContent = item.dataset.tipDetail;
  tooltip.replaceChildren(title, detail);
  tooltip.hidden = false;

  // Place above the item (or its bar), centered and kept inside the chart.
  const anchor = item.querySelector("[data-tip-anchor]") || item;
  const figRect = figure.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  const centered = rect.left - figRect.left + (rect.width - tooltip.offsetWidth) / 2;
  const left = Math.min(Math.max(centered, 0), Math.max(figRect.width - tooltip.offsetWidth, 0));
  let top = rect.top - figRect.top - tooltip.offsetHeight - 6;
  if (top < 0) top = rect.bottom - figRect.top + 6; // no room above: show below
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

// Hover on desktop, focus/tap on keyboard and touch screens.
function setupTooltip(containerId, tooltipId, figureId, itemSelector) {
  const container = document.getElementById(containerId);
  const tooltip = document.getElementById(tooltipId);
  const figure = document.getElementById(figureId);

  const show = (event) => {
    const item = event.target.closest(itemSelector);
    if (item) showTooltip(tooltip, figure, item);
  };
  const hide = (event) => {
    // On touch screens pointerout fires right after the tap; let focus handle it instead.
    if (event.pointerType === "touch") return;
    const next = event.relatedTarget;
    if (!(next && next.closest && next.closest(itemSelector))) tooltip.hidden = true;
  };

  container.addEventListener("pointerover", show);
  container.addEventListener("focusin", show);
  container.addEventListener("pointerout", hide);
  container.addEventListener("focusout", hide);
}

// ===== Render functions =====
function renderHeader() {
  document.getElementById("current-month").textContent = currentMonthName();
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

function createIconButton(className, label, symbol, id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `btn-icon ${className}`;
  button.dataset.id = id;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = symbol;
  return button;
}

function createTransactionItem(t) {
  // Built with textContent (not innerHTML) so user text can't inject HTML.
  const li = document.createElement("li");
  li.className = "transaction-item";
  if (t.id === ui.editingId) li.classList.add("editing");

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

  const name = `${title.textContent}, ${formatCurrency(t.amount)}`;
  const actions = document.createElement("div");
  actions.className = "transaction-actions";
  actions.append(
    createIconButton("btn-edit", `Edit ${name}`, "✎", t.id),
    createIconButton("btn-delete", `Delete ${name}`, "✕", t.id)
  );

  li.append(details, amount, actions);
  return li;
}

// Rebuilds the category filter list only when its options actually change,
// so an open dropdown isn't reset while the user is using it.
function renderFilterCategories() {
  const select = document.getElementById("filter-category");
  const names = getFilterCategories();
  const signature = names.join("|");
  if (select.dataset.signature !== signature) {
    select.replaceChildren(new Option("All categories", "all"), ...names.map((n) => new Option(n, n)));
    select.dataset.signature = signature;
  }
  // Keep the current choice if it's still in the list; otherwise reset to "all".
  if (!names.includes(ui.filters.category)) ui.filters.category = "all";
  select.value = ui.filters.category;
}

function renderTransactions() {
  const total = state.transactions.length;
  const visible = getFilteredTransactions();
  const filtered = hasActiveFilters();

  document.getElementById("transaction-list").replaceChildren(...visible.map(createTransactionItem));

  const empty = document.getElementById("transactions-empty");
  empty.hidden = visible.length > 0;
  empty.textContent = total === 0
    ? "No transactions yet. Add your first one using the form."
    : "No transactions match your filters.";

  document.getElementById("transaction-count").textContent = filtered
    ? `${visible.length} of ${plural(total, "entry", "entries")}`
    : plural(total, "entry", "entries");

  document.getElementById("filter-clear").hidden = !filtered;
  document.getElementById("export-csv").disabled = visible.length === 0;

  const rangeOk = isDateRangeValid();
  setFieldError("filter-from", "filter-error", rangeOk ? "" : "\"From\" date must be on or before the \"To\" date.");
  document.getElementById("filter-to").setAttribute("aria-invalid", rangeOk ? "false" : "true");
}

function createGoalItem(goal) {
  const { percent, remaining, complete } = getGoalProgress(goal);

  const li = document.createElement("li");
  li.className = `goal${complete ? " complete" : ""}`;
  li.dataset.id = goal.id;
  li.tabIndex = -1; // lets us move focus here after actions

  const info = document.createElement("div");
  info.className = "goal-info";
  const name = document.createElement("span");
  name.className = "goal-name";
  name.textContent = goal.name;
  const amount = document.createElement("span");
  amount.className = "goal-amount";
  amount.textContent = `${formatCurrency(goal.saved)} of ${formatCurrency(goal.target)}`;
  info.append(name, amount);

  const track = document.createElement("div");
  track.className = "progress";
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", `${goal.name} progress`);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", String(Math.floor(Math.min(percent, 100))));
  const bar = document.createElement("div");
  bar.className = `progress-bar${complete ? " complete" : ""}`;
  bar.style.width = `${Math.min(percent, 100)}%`;
  track.append(bar);

  const footer = document.createElement("div");
  footer.className = "goal-footer";
  const status = document.createElement("span");
  status.className = "goal-status";
  status.textContent = complete
    ? `🎉 Goal reached! (${formatPercent(percent)})`
    : `${formatPercent(percent)} saved · ${formatCurrency(remaining)} to go`;

  const actions = document.createElement("div");
  actions.className = "goal-actions";
  const isOpen = ui.openGoalId === goal.id;
  if (!complete) {
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn btn-secondary btn-small goal-add-btn";
    addBtn.textContent = "+ Add Money";
    addBtn.setAttribute("aria-expanded", String(isOpen));
    addBtn.setAttribute("aria-label", `Add money to ${goal.name}`);
    actions.append(addBtn);
  }
  actions.append(createIconButton("btn-danger goal-delete-btn", `Delete goal ${goal.name}`, "✕", goal.id));
  footer.append(status, actions);

  li.append(info, track, footer);

  if (isOpen && !complete) {
    const form = document.createElement("form");
    form.className = "goal-contribute";
    form.dataset.id = goal.id;
    form.noValidate = true;

    const inputId = `contribute-${goal.id}`;
    const label = document.createElement("label");
    label.className = "visually-hidden";
    label.htmlFor = inputId;
    label.textContent = `Amount to add to ${goal.name}`;
    const input = document.createElement("input");
    input.type = "number";
    input.id = inputId;
    input.inputMode = "decimal";
    input.min = "0.01";
    input.step = "0.01";
    input.placeholder = "Amount ($)";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "btn btn-primary btn-small";
    submit.textContent = "Add";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn btn-secondary btn-small goal-contribute-cancel";
    cancel.textContent = "Cancel";
    const error = document.createElement("p");
    error.className = "field-error";
    error.setAttribute("aria-live", "polite");

    form.append(label, input, submit, cancel, error);
    li.append(form);
  }
  return li;
}

function renderGoals() {
  // Close a stale "Add Money" form (goal deleted or completed elsewhere).
  const openGoal = state.goals.find((g) => g.id === ui.openGoalId);
  if (!openGoal || getGoalProgress(openGoal).complete) ui.openGoalId = null;

  document.getElementById("goal-list").replaceChildren(...state.goals.map(createGoalItem));
  document.getElementById("goals-empty").hidden = state.goals.length > 0;

  const summary = document.getElementById("goals-summary");
  if (state.goals.length === 0) {
    summary.textContent = "";
    return;
  }
  let savedCents = 0;
  let targetCents = 0;
  let completed = 0;
  for (const goal of state.goals) {
    savedCents += toCents(goal.saved);
    targetCents += toCents(goal.target);
    if (getGoalProgress(goal).complete) completed += 1;
  }
  summary.textContent =
    `${formatCurrency(savedCents / 100)} saved of ${formatCurrency(targetCents / 100)} across ` +
    `${plural(state.goals.length, "goal")} · ${completed} reached. ` +
    "Goal savings are tracked separately from your balance.";
}

function createBarRow({ category, total, count }, maxTotal, grandTotal) {
  const share = ((total / grandTotal) * 100).toFixed(1);
  const countText = plural(count, "transaction");

  const li = document.createElement("li");
  li.className = "bar-row";
  li.tabIndex = 0; // focusable so keyboard and touch users get the tooltip too
  li.dataset.category = category;
  li.dataset.total = String(total);
  li.dataset.count = String(count);
  li.dataset.share = share;
  li.dataset.tipTitle = category;
  li.dataset.tipDetail = `${formatCurrency(total)} · ${share}% of spending · ${countText}`;
  li.setAttribute("aria-label", `${category}: ${formatCurrency(total)}, ${share}% of spending, ${countText}`);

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

function renderCategoryChart() {
  const data = getCategoryTotals(ui.chartPeriod);
  const list = document.getElementById("category-chart");
  const empty = document.getElementById("chart-empty");
  const summary = document.getElementById("chart-summary");
  const periodText = ui.chartPeriod === "month" ? `in ${currentMonthName()}` : "all time";
  document.getElementById("chart-tooltip").hidden = true;

  if (data.length === 0) {
    list.replaceChildren();
    summary.textContent = "";
    empty.textContent = ui.chartPeriod === "month"
      ? `No expenses in ${currentMonthName()} yet.`
      : "No expenses yet. Add one to see your spending by category.";
    empty.hidden = false;
    return;
  }

  const grandTotal = data.reduce((sum, d) => sum + toCents(d.total), 0) / 100;
  empty.hidden = true;
  summary.textContent =
    `${formatCurrency(grandTotal)} spent ${periodText} across ${plural(data.length, "category", "categories")}`;
  list.replaceChildren(...data.map((d) => createBarRow(d, data[0].total, grandTotal)));
}

function createColumn(month, maxTotal, isCurrent) {
  const height = maxTotal > 0 ? (month.total / maxTotal) * 100 : 0;
  const detail = `${formatCurrency(month.total)} spent · ${plural(month.count, "transaction")}`;

  const li = document.createElement("li");
  li.className = `column${isCurrent ? " current" : ""}`;
  li.tabIndex = 0;
  li.dataset.month = month.key;
  li.dataset.total = String(month.total);
  li.dataset.tipTitle = isCurrent ? `${month.fullLabel} (this month)` : month.fullLabel;
  li.dataset.tipDetail = detail;
  li.setAttribute("aria-label", `${month.fullLabel}: ${detail}`);

  const plot = document.createElement("span");
  plot.className = "column-plot";
  const bar = document.createElement("span");
  bar.className = "column-bar";
  bar.dataset.tipAnchor = "";
  bar.style.height = `${height}%`;
  const value = document.createElement("span");
  value.className = "column-value";
  value.textContent = month.total > 0 ? compactCurrencyFormatter.format(month.total) : "$0";
  value.style.bottom = `calc(${height}% + 4px)`;
  plot.append(bar, value);

  const label = document.createElement("span");
  label.className = "column-label";
  label.textContent = month.shortLabel;
  label.setAttribute("aria-hidden", "true");

  li.append(plot, label);
  return li;
}

function renderTrendChart() {
  const data = getMonthlyTrend();
  const maxTotal = Math.max(...data.map((d) => d.total));
  const totalCents = data.reduce((sum, d) => sum + toCents(d.total), 0);
  document.getElementById("trend-tooltip").hidden = true;

  document.getElementById("trend-summary").textContent = totalCents === 0
    ? `No expenses in the last ${TREND_MONTHS} months yet.`
    : `Average ${formatCurrency(totalCents / data.length / 100)} per month over the last ${TREND_MONTHS} months`;

  // An all-$0 chart is just empty space, so hide it until there's data.
  const chart = document.getElementById("trend-chart");
  chart.hidden = totalCents === 0;
  chart.replaceChildren(
    ...data.map((d, i) => createColumn(d, maxTotal, i === data.length - 1))
  );
}

function renderCharts() {
  renderCategoryChart();
  renderTrendChart();
}

function render() {
  renderHeader();
  renderSummary();
  renderBudget();
  renderFilterCategories();
  renderTransactions();
  renderGoals();
  renderCharts();
}

// ===== Event listeners =====
function setupEventListeners() {
  // Transactions
  const form = document.getElementById("transaction-form");
  form.addEventListener("submit", handleFormSubmit);
  form.addEventListener("keydown", handleFormKeydown);
  document.querySelectorAll('input[name="type"]').forEach((radio) =>
    radio.addEventListener("change", handleTypeChange)
  );
  document.getElementById("form-cancel").addEventListener("click", () => {
    const id = ui.editingId;
    exitEditMode();
    renderTransactions();
    const editButton = id && document.querySelector(`.btn-edit[data-id="${CSS.escape(id)}"]`);
    if (editButton) editButton.focus();
  });
  document.getElementById("transaction-list").addEventListener("click", handleListClick);

  // Filters & export
  const filters = document.getElementById("filters");
  filters.addEventListener("change", handleFilterChange);
  filters.addEventListener("submit", (event) => event.preventDefault());
  document.getElementById("filter-clear").addEventListener("click", clearFilters);
  document.getElementById("export-csv").addEventListener("click", handleExport);

  // Budget
  document.getElementById("budget-edit-btn").addEventListener("click", () => {
    document.getElementById("budget-form").hidden ? openBudgetForm() : closeBudgetForm();
  });
  document.getElementById("budget-cancel-btn").addEventListener("click", closeBudgetForm);
  document.getElementById("budget-form").addEventListener("submit", handleBudgetSubmit);
  document.getElementById("budget-input").addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeBudgetForm();
  });

  // Savings goals
  document.getElementById("goal-new-btn").addEventListener("click", () => {
    document.getElementById("goal-form").hidden ? openGoalForm() : closeGoalForm();
  });
  document.getElementById("goal-cancel-btn").addEventListener("click", closeGoalForm);
  const goalForm = document.getElementById("goal-form");
  goalForm.addEventListener("submit", handleGoalSubmit);
  goalForm.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeGoalForm();
  });
  const goalList = document.getElementById("goal-list");
  goalList.addEventListener("click", handleGoalListClick);
  goalList.addEventListener("submit", handleGoalListSubmit);
  goalList.addEventListener("keydown", handleGoalListKeydown);

  // Charts
  document.querySelector(".segmented").addEventListener("click", handlePeriodClick);
  setupTooltip("category-chart", "chart-tooltip", "category-chart-figure", ".bar-row");
  setupTooltip("trend-chart", "trend-tooltip", "trend-chart-figure", ".column");

  // Pick up changes made in another tab of the same site.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = loadState();
    if (ui.editingId && !state.transactions.some((t) => t.id === ui.editingId)) exitEditMode();
    render();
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
