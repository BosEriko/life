import test from "node:test";
import assert from "node:assert/strict";
import { cleanPlan, migrateRecord, migrateSettings } from "../scripts/finance-data.mjs";

const apply = (target, patch) => { const next = structuredClone(target); for (const [path, value] of patch) { let at = next; for (const key of path.slice(0, -1)) at = at[key]; at[path.at(-1)] = value; } return next; };
const settings = {
  accounts: { php: { name: "Cash", currency: "PHP", initialMinor: 100, balanceMinor: 200 }, usd: { name: "Dollar", currency: "USD", initialMinor: 1000, balanceMinor: 2000, source: "wise" }, yen: { name: "Yen", currency: "JPY", initialMinor: 5, balanceMinor: 7 } },
  budgets: { b: { name: "Food", currency: "JPY", amountMinor: 30 } },
};
const tasks = { t: { finance: { accountId: "yen", amountMinor: 9 } }, u: { finance: { accountId: "usd", amountMinor: 900 } }, plain: {} };

test("records relabel to PHP and scale currencies without decimals", () => {
  assert.equal(migrateRecord({ currency: "PHP", amountMinor: 5 }), null);
  assert.equal(migrateRecord({ amountMinor: 5 }), null);
  assert.deepEqual(migrateRecord({ currency: "USD", amountMinor: 5 }), { currency: "PHP" });
  assert.deepEqual(migrateRecord({ currency: "JPY", amountMinor: 5 }), { currency: "PHP", amountMinor: 500 });
  assert.throws(() => migrateRecord({ currency: "XYZ", amountMinor: 5 }), /Unknown currency/);
});

test("settings migrate once, drop other Wise links and change nothing on a second run", () => {
  const plan = migrateSettings(settings, tasks, { USD: "usd", PHP: "php" });
  const next = apply(settings, plan.settingsPatch);
  const nextTasks = apply({ tasks }, plan.taskPatch).tasks;
  assert.equal(next.currency, "PHP");
  assert.deepEqual(next.accounts.usd, { name: "Dollar", currency: "PHP", initialMinor: 1000, balanceMinor: 2000, source: null });
  assert.deepEqual(next.accounts.yen, { name: "Yen", currency: "PHP", initialMinor: 500, balanceMinor: 700 });
  assert.equal(next.budgets.b.amountMinor, 3000);
  assert.equal(nextTasks.t.finance.amountMinor, 900);
  assert.equal(nextTasks.u.finance.amountMinor, 900);
  assert.deepEqual(plan.keptLinks, { PHP: "php" });
  const again = migrateSettings(next, nextTasks, plan.keptLinks);
  assert.deepEqual([again.settingsPatch, again.taskPatch, again.droppedLinks], [[], [], []]);
});

test("a currency chosen later is kept", () => {
  assert.deepEqual(migrateSettings({ currency: "USD", accounts: {} }, {}, { USD: "a" }).settingsPatch, []);
});

test("cleanup waits for migration, removes only retired fields and reports unknown ones", () => {
  const user = (data, records) => ({ settings: { data: () => data }, records: { docs: records.map((record) => ({ data: () => record })) } });
  assert.equal(cleanPlan(user(settings, [])).ready, false);
  assert.equal(cleanPlan(user({ currency: "PHP" }, [{ currency: "USD" }])).ready, false);
  const plan = cleanPlan(user({ currency: "PHP", accounts: { a: { currency: "PHP", odd: 1 }, b: {} } }, [{ currency: "PHP" }, {}]));
  assert.equal(plan.ready, true);
  assert.deepEqual(plan.paths, [["accounts", "a", "currency"]]);
  assert.deepEqual(plan.counts, { accounts: 1, budgets: 0, records: 1 });
  assert.deepEqual(plan.unknown, { "accounts.odd": 1 });
});
