import test from "node:test";
import assert from "node:assert/strict";
import { NAV_IDS, orderBy, readNavOrder, readOrder, readSubmenuOrder } from "../src/lib/nav-order.ts";

test("missing or malformed menu order falls back to the default", () => {
  assert.deepEqual(readNavOrder(undefined), [...NAV_IDS]);
  assert.deepEqual(readNavOrder("finance"), [...NAV_IDS]);
  assert.deepEqual(readNavOrder([1, null, {}]), [...NAV_IDS]);
});

test("a saved order is kept, with unknown and duplicate entries dropped", () => {
  assert.deepEqual(readNavOrder(["finance", "health", "recipe", "journal"]), ["finance", "health", "recipe", "journal"]);
  assert.deepEqual(readNavOrder(["journal", "settings", "journal", "health"]), ["journal", "finance", "recipe", "health"]);
});

test("menu items missing from a saved order return next to their default neighbor", () => {
  assert.deepEqual(readNavOrder(["recipe"]), ["health", "journal", "finance", "recipe"]);
  assert.deepEqual(readNavOrder(["finance", "recipe", "health"]), ["finance", "recipe", "health", "journal"]);
});

test("items are sorted to match the order", () => {
  const items = NAV_IDS.map((id) => ({ id }));
  assert.deepEqual(orderBy(items, ["recipe", "finance", "journal", "health"]).map((item) => item.id), ["recipe", "finance", "journal", "health"]);
});

test("sub-page order defaults per section and ignores pages from other sections", () => {
  assert.deepEqual(readSubmenuOrder(undefined), { health: ["dashboard", "database", "summary"], journal: ["notes", "tasks", "todo", "board"], finance: ["dashboard", "accounts", "records", "debts", "budgets"] });
  const order = readSubmenuOrder({ health: ["summary", "notes", "database"], finance: ["analytics", "notes"], journal: "board" });
  assert.deepEqual(order.health, ["dashboard", "summary", "database"]);
  assert.deepEqual(order.finance, ["dashboard", "accounts", "records", "debts", "budgets"]);
  assert.deepEqual(order.journal, ["notes", "tasks", "todo", "board"]);
});

test("the shared order reader keeps the same rules for any list", () => {
  assert.deepEqual(readOrder(["b", "x", "b"], ["a", "b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(readOrder(["c", "a"], ["a", "b", "c"]), ["c", "a", "b"]);
});

test("a new Debts page lands after Records in saved Finance orders", () => {
  assert.deepEqual(readSubmenuOrder({ finance: ["dashboard", "accounts", "records", "analytics"] }).finance, ["dashboard", "accounts", "records", "debts", "budgets"]);
  assert.deepEqual(readSubmenuOrder({ finance: ["analytics", "records", "dashboard", "accounts"] }).finance, ["records", "debts", "budgets", "dashboard", "accounts"]);
  assert.deepEqual(readSubmenuOrder({ finance: ["debts", "dashboard", "accounts", "records", "analytics"] }).finance, ["debts", "budgets", "dashboard", "accounts", "records"]);
});

test("a menu saved before Records joined Health keeps its order", () => {
  assert.deepEqual(readNavOrder(["records", "finance", "health", "journal"]), ["recipe", "finance", "health", "journal"]);
  assert.deepEqual(readSubmenuOrder({ records: ["summary", "database"] }).health, ["dashboard", "summary", "database"]);
  assert.deepEqual(readSubmenuOrder({ records: ["summary", "database"], health: ["database", "dashboard", "summary"] }).health, ["database", "dashboard", "summary"]);
});
