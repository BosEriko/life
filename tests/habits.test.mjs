import test from "node:test";
import assert from "node:assert/strict";
import { HABIT_LIMITS, habitCheckPayload, habitValidation, readHabitChecks, readHabits } from "../src/lib/habits.ts";

const names = (value, tone) => readHabits(value).filter((habit) => habit.tone === tone).map((habit) => habit.name);

test("everyone starts with the same good and bad habits", () => {
  for (const value of [undefined, null, "x", []]) {
    assert.deepEqual(names(value, "good"), ["Bath", "Brush", "10k steps"]);
    assert.deepEqual(names(value, "bad"), ["Junk food", "Junk drink", "Off-window eating"]);
  }
});

test("starting habits can be renamed, hidden and deleted, and new ones added", () => {
  const stored = { bath: { name: "Shower", icon: "droplet" }, brushTeeth: { hidden: true }, steps: { deleted: true }, read: { name: "Read", icon: "book", tone: "good", order: 3 }, smoke: { name: "Smoking", icon: "smoking", tone: "bad", order: 3 } };
  assert.deepEqual(names(stored, "good"), ["Shower", "Brush", "Read"]);
  assert.deepEqual(names(stored, "bad"), ["Junk food", "Junk drink", "Off-window eating", "Smoking"]);
  assert.equal(readHabits(stored).find((habit) => habit.id === "brushTeeth").hidden, true);
  assert.deepEqual(names({ read: { ...stored.read, deleted: true }, broken: { name: "No tone" } }, "good"), ["Bath", "Brush", "10k steps"]);
});

test("food log habits can only be hidden", () => {
  const junk = readHabits({ junkFood: { deleted: true, hidden: true, name: "Nope", tone: "good" } }).find((habit) => habit.id === "junkFood");
  assert.deepEqual(junk, { id: "junkFood", name: "Junk food", icon: "burger", tone: "bad", order: 0, hidden: true, tracked: true });
});

test("habit names must be filled in and unique, with a limit per list", () => {
  const habits = readHabits(undefined);
  assert.equal(habitValidation({ id: "a", name: "Read", tone: "good" }, habits), null);
  assert.equal(habitValidation({ id: "bath", name: "Bath", tone: "good" }, habits), null);
  assert.ok(habitValidation({ id: "a", name: "  ", tone: "good" }, habits));
  assert.ok(habitValidation({ id: "a", name: " bath ", tone: "good" }, habits));
  assert.ok(habitValidation({ id: "a", name: "x".repeat(HABIT_LIMITS.name + 1), tone: "good" }, habits));
  const full = readHabits(Object.fromEntries(Array.from({ length: HABIT_LIMITS.perTone }, (_, index) => [`b${index}`, { name: `Bad ${index}`, tone: "bad" }])));
  assert.ok(habitValidation({ id: "a", name: "One more", tone: "bad" }, full));
  assert.equal(habitValidation({ id: "b1", name: "Renamed", tone: "bad" }, full), null);
});

test("check-offs saved before and after this change are both read", () => {
  assert.deepEqual(readHabitChecks({ bath: true, steps: false, done: { read: true, bad: "x" } }), { bath: true, steps: false, read: true });
  assert.deepEqual(readHabitChecks(undefined), {});
  assert.deepEqual(habitCheckPayload("brushTeeth", true), { brushTeeth: true });
  assert.deepEqual(habitCheckPayload("read", false), { done: { read: false } });
});
