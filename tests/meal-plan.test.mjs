import test from "node:test";
import assert from "node:assert/strict";
import { isProviderRecipe, readMeals, weekDays, weekStart } from "../src/lib/meal-plan.ts";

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
