import test from "node:test";
import assert from "node:assert/strict";
import { isProviderRecipe, monthWeeks, readMeals, weekDays, weekStart } from "../src/lib/meal-plan.ts";

test("a week runs Monday to Sunday, across months and years", () => {
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
  assert.equal(weekStart("2026-12-20"), "2026-12-14");
  assert.equal(weekStart("2027-01-01"), "2026-12-28");
  assert.deepEqual(weekDays("2026-12-28").slice(3, 5), ["2026-12-31", "2027-01-01"]);
  assert.equal(weekDays("2026-12-14").length, 7);
});

test("planned meals are read in the order added and broken ones are dropped", () => {
  const meal = { day: "2026-12-16", slot: "lunch", title: "Adobo", addedAt: "2" };
  const meals = readMeals({ b: meal, a: { ...meal, title: "Rice", addedAt: "1" }, bad: { ...meal, slot: "brunch" }, gone: null });
  assert.deepEqual(meals.map((item) => item.title), ["Rice", "Adobo"]);
  assert.equal(meals[0].recipeId, null);
  assert.deepEqual(readMeals(undefined), []);
});

test("only Spoonacular recipe ids are credited to them", () => {
  assert.equal(isProviderRecipe("716429"), true);
  assert.equal(isProviderRecipe("7a1c-own"), false);
  assert.equal(isProviderRecipe(null), false);
});

test("a month calendar covers every week the month touches", () => {
  assert.deepEqual(monthWeeks("2026-12-16"), ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  assert.deepEqual(monthWeeks("2027-02-10"), ["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"]);
  assert.equal(monthWeeks("2026-08-31").length, 6);
});
