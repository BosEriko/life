import test from "node:test";
import assert from "node:assert/strict";
import { budgetMatches, budgetOverlaps, budgetOwner, budgetPeriodBounds, budgetProgress, budgetRecords, budgetValidation, daysInclusive, monthlyBudgetTotal } from "../src/lib/finance-budgets.ts";

const food = { id: "b", name: "Food", color: "#F44336", icon: "utensils", amountMinor: 210000, period: "weekly", categoryIds: ["food"], accountIds: [], labels: [], fixed: false, order: 0 };
const scope = { categoryIdsOf: (category) => category === "groceries" ? ["groceries", "food"] : [category], defaultAccountIds: new Set(["cash"]) };
const record = { type: "expense", accountId: "cash", category: "groceries", labels: [], date: "2026-11-23" };

test("period bounds follow calendar boundaries with Monday weeks", () => {
  assert.deepEqual(budgetPeriodBounds("daily", "2026-11-24"), { start: "2026-11-24", end: "2026-11-24" });
  assert.deepEqual(budgetPeriodBounds("weekly", "2026-11-24"), { start: "2026-11-23", end: "2026-11-29" });
  assert.deepEqual(budgetPeriodBounds("weekly", "2026-11-29"), { start: "2026-11-23", end: "2026-11-29" });
  assert.deepEqual(budgetPeriodBounds("weekly", "2026-11-24", -1), { start: "2026-11-16", end: "2026-11-22" });
  assert.deepEqual(budgetPeriodBounds("monthly", "2026-02-10"), { start: "2026-02-01", end: "2026-02-28" });
  assert.deepEqual(budgetPeriodBounds("monthly", "2026-01-10", -1), { start: "2025-12-01", end: "2025-12-31" });
  assert.deepEqual(budgetPeriodBounds("yearly", "2026-11-24", -1), { start: "2025-01-01", end: "2025-12-31" });
  assert.equal(daysInclusive("2026-11-23", "2026-11-29"), 7);
});

test("matching requires expense, category, account and label filters", () => {
  assert.equal(budgetMatches(food, record, scope), true);
  for (const patch of [{ type: "income" }, { category: "shopping" }, { accountId: "excluded" }]) assert.equal(budgetMatches(food, { ...record, ...patch }, scope), false);
  assert.equal(budgetMatches({ ...food, accountIds: ["excluded"] }, { ...record, accountId: "excluded" }, scope), true);
  assert.equal(budgetMatches({ ...food, categoryIds: [] }, { ...record, category: "shopping" }, scope), true);
  assert.equal(budgetMatches({ ...food, labels: ["Trip"] }, record, scope), false);
  assert.equal(budgetMatches({ ...food, labels: ["Trip"] }, { ...record, labels: ["Trip", "Lunch"] }, scope), true);
  assert.equal(budgetRecords(food, [food], [record, { ...record, date: "2026-11-30" }], "2026-11-23", "2026-11-29", scope).length, 1);
});

test("daily allowance divides what is left by days left including today, rounded down", () => {
  assert.equal(budgetProgress(food, 0, "2026-11-23", "2026-11-29", "2026-11-23", 100).dailyAllowanceMinor, 30000);
  const day1 = budgetProgress(food, 100000, "2026-11-23", "2026-11-29", "2026-11-23", 100);
  assert.equal(day1.dailyAllowanceMinor, 15700);
  assert.equal(day1.expectedMinor, 30000);
  assert.equal(day1.projectedMinor, 700000);
  assert.equal(day1.status, "at-risk");
  assert.equal(day1.early, true);
  assert.equal(budgetProgress(food, 100000, "2026-11-23", "2026-11-29", "2026-11-24", 100).dailyAllowanceMinor, 18300);
  assert.equal(budgetProgress(food, 190000, "2026-11-23", "2026-11-29", "2026-11-29", 100).dailyAllowanceMinor, 20000);
  const over = budgetProgress(food, 230000, "2026-11-23", "2026-11-29", "2026-11-25", 100);
  assert.equal(over.status, "over");
  assert.equal(over.dailyAllowanceMinor, 0);
  assert.equal(over.leftMinor, -20000);
});

test("status is on track within pace, skips pace for fixed and daily budgets, and finishes past periods", () => {
  assert.equal(budgetProgress(food, 50000, "2026-11-23", "2026-11-29", "2026-11-25", 100).status, "on-track");
  assert.equal(budgetProgress({ ...food, fixed: true }, 100000, "2026-11-23", "2026-11-29", "2026-11-23", 100).status, "on-track");
  assert.equal(budgetProgress({ ...food, period: "daily" }, 100000, "2026-11-23", "2026-11-23", "2026-11-23", 100).paced, false);
  assert.equal(budgetProgress(food, 100000, "2026-11-16", "2026-11-22", "2026-11-24", 100).status, "under");
  assert.equal(budgetProgress(food, 300000, "2026-11-16", "2026-11-22", "2026-11-24", 100).status, "over");
});

test("validation checks fields and accounts", () => {
  const accounts = [{ id: "cash", type: "Cash" }, { id: "mom", type: "Debt" }];
  assert.equal(budgetValidation(food, accounts), null);
  for (const patch of [{ name: " " }, { amountMinor: 0 }, { period: "hourly" }, { color: "red" }, { accountIds: ["mom"] }, { accountIds: ["missing"] }]) assert.notEqual(budgetValidation({ ...food, ...patch }, accounts), null);
});

test("monthly budgets add up, frozen ones count as zero, and none at all is null", () => {
  const monthly = { ...food, period: "monthly" };
  assert.equal(monthlyBudgetTotal([monthly, { ...monthly, amountMinor: 40000, freezable: true }, food], false), 250000);
  assert.equal(monthlyBudgetTotal([monthly, { ...monthly, amountMinor: 40000, freezable: true }], true), 210000);
  assert.equal(monthlyBudgetTotal([food], false), null);
});

test("a record belongs to the most specific budget: labels, closest category, accounts, then list order", () => {
  const tagged = { ...record, labels: ["luke", "bos"] };
  const everything = { ...food, id: "all", categoryIds: [], order: 0 };
  const cash = { ...everything, id: "cash", accountIds: ["cash"], order: 1 };
  const main = { ...food, id: "main", order: 2 };
  const exact = { ...food, id: "exact", categoryIds: ["groceries"], order: 3 };
  const bos = { ...everything, id: "bos", labels: ["bos"], order: 5 };
  const luke = { ...everything, id: "luke", labels: ["luke"], order: 4 };
  const owner = (budgets, item = tagged) => budgetOwner(budgets, item, scope)?.id ?? null;
  assert.equal(owner([everything, cash, main, exact, bos, luke]), "luke");
  assert.equal(owner([everything, cash, main, exact, bos, { ...luke, order: 6 }]), "bos");
  assert.equal(owner([everything, cash, main, exact, bos, luke], record), "exact");
  assert.equal(owner([everything, cash, main]), "main");
  assert.equal(owner([everything, cash]), "cash");
  assert.equal(owner([everything]), "all");
  assert.equal(owner([luke], record), null);
});

test("each record counts once per period and overlaps name the budget that took it", () => {
  const main = { ...food, id: "main" };
  const luke = { ...food, id: "luke", categoryIds: [], labels: ["luke"], order: 1 };
  const rest = { ...food, id: "rest", categoryIds: [], order: 2 };
  const daily = { ...food, id: "daily", period: "daily" };
  const budgets = [main, luke, rest, daily];
  const records = [{ ...record, id: "1", amountMinor: 100, labels: ["luke"] }, { ...record, id: "2", amountMinor: 20 }, { ...record, id: "3", amountMinor: 3, category: "shopping" }, { ...record, id: "4", amountMinor: 1000, labels: ["luke"], date: "2026-11-30" }];
  const ids = (budget) => budgetRecords(budget, budgets, records, "2026-11-23", "2026-11-29", scope).map((item) => item.id);
  assert.deepEqual([main, luke, rest].map(ids), [["2"], ["1"], ["3"]]);
  assert.deepEqual(ids(daily), ["1", "2"]);
  const overlaps = (budget) => budgetOverlaps(budget, budgets, records, "2026-11-23", "2026-11-29", scope).map((item) => [item.budget.id, item.count, item.amountMinor]);
  assert.deepEqual(overlaps(main), [["luke", 1, 100]]);
  assert.deepEqual(overlaps(rest), [["luke", 1, 100], ["main", 1, 20]]);
  assert.deepEqual(overlaps(luke), []);
});
