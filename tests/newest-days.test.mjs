import test from "node:test";
import assert from "node:assert/strict";
import { loadNewestDays } from "../src/lib/newest-days.ts";

const log = (days, perDay) => Array.from({ length: days * perDay }, (_, index) => ({ id: index, date: String(9999 - Math.floor(index / perDay)) }));

async function load(all, days, max = 2000) {
  let reads = 0;
  const entries = await loadNewestDays(async (after, size) => {
    const start = after ? all.indexOf(after) + 1 : 0;
    const page = all.slice(start, start + size);
    reads += page.length;
    return page;
  }, (entry) => entry.date, days, max);
  return { entries, reads };
}

test("a limit counts days, and every day comes back complete", async () => {
  for (const perDay of [1, 3, 5, 12, 40]) {
    const all = log(30, perDay);
    const { entries } = await load(all, 7);
    assert.deepEqual(entries, all.slice(0, 7 * perDay));
  }
});

test("having fewer days than asked returns everything", async () => {
  const all = log(3, 4);
  assert.deepEqual((await load(all, 7)).entries, all);
  assert.deepEqual((await load([], 7)).entries, []);
});

test("reads stay small and never pass the cap", async () => {
  assert.equal((await load(log(500, 4), 1)).reads, 10);
  const capped = await load(log(10, 100), 7, 250);
  assert.equal(capped.entries.length, 250);
  assert.equal(capped.reads, 250);
});
