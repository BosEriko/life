import test from "node:test";
import assert from "node:assert/strict";
import { matchesRecipe, recipeLines, recipeValidation, scaleIngredient } from "../src/lib/recipes.ts";
import { readSpoonacularRecipe } from "../src/lib/spoonacular.ts";
import { canSpend, claimState, ensureDaily, FRESH_MS, openRecipe, RETRY_MS, utcDay } from "../src/lib/recipe-cache.ts";

const NOW = Date.UTC(2026, 11, 16, 9);
const details = (title) => ({ title, image: null, servings: 2, minutes: 30, ingredients: ["1 egg"], steps: [], calories: 100, sodium: 50, sourceName: null, sourceUrl: null });

function memoryStore({ cache = {}, catalog = [], usage = { total: 0, people: {} } } = {}) {
  const daily = {};
  const attempts = {};
  const add = (uid, points) => { usage.total += points; if (uid) usage.people[uid] = (usage.people[uid] ?? 0) + points; };
  return {
    usage, cache, daily,
    cached: async (id) => cache[id] ?? null,
    catalog: async () => [...catalog],
    claimDaily: async (day, now) => {
      if (daily[day]?.recipeId) return "done";
      const state = claimState(daily[day] ?? { claimedAt: null, failedAt: null }, now);
      if (state === "won") daily[day] = { claimedAt: now, failedAt: null };
      return state;
    },
    releaseDaily: async (day, failedAt) => { daily[day] = { claimedAt: null, failedAt }; },
    finishDaily: async (day, recipe, now) => {
      daily[day] = { recipeId: recipe.recipeId };
      cache[recipe.recipeId] = { details: recipe.details, fetchedAt: now };
      catalog.push({ recipeId: recipe.recipeId, title: recipe.details.title, image: null, minutes: 30, calories: 100, day });
    },
    claimRefresh: async (id, now) => {
      const state = claimState(attempts[id] ?? { claimedAt: null, failedAt: null }, now);
      if (state === "won") attempts[id] = { claimedAt: now, failedAt: null };
      return state;
    },
    releaseRefresh: async (id, failedAt) => { attempts[id] = { claimedAt: null, failedAt }; },
    finishRefresh: async (id, next, now) => { attempts[id] = undefined; cache[id] = { details: next, fetchedAt: now }; },
    reserve: async (day, uid, points) => { if (!canSpend(usage, uid, points)) return false; add(uid, points); return true; },
    settle: async (day, uid, difference) => add(uid, difference),
  };
}

function provider(reply) {
  const calls = { random: 0, byId: 0 };
  return { calls, random: async () => { calls.random += 1; return reply; }, byId: async () => { calls.byId += 1; return reply; } };
}

test("ingredient amounts scale and lines without a leading amount stay as written", () => {
  assert.equal(scaleIngredient("1 1/2 cups rice", 2), "3 cups rice");
  assert.equal(scaleIngredient("2 eggs", 0.5), "1 eggs");
  assert.equal(scaleIngredient("1/3 cup milk", 2), "2/3 cup milk");
  assert.equal(scaleIngredient("½ tsp salt", 3), "1 1/2 tsp salt");
  assert.equal(scaleIngredient("1½ tsp salt", 2), "3 tsp salt");
  assert.equal(scaleIngredient("0.5 kg pork", 3), "1 1/2 kg pork");
  assert.equal(scaleIngredient("250g flour", 1 / 3), "83g flour");
  assert.equal(scaleIngredient("1-2 tbsp olive oil", 2), "2-4 tbsp olive oil");
  assert.equal(scaleIngredient("2 to 3 cloves garlic", 2), "4 to 6 cloves garlic");
  assert.equal(scaleIngredient("about 2 cups cauliflower", 2), "about 4 cups cauliflower");
  assert.equal(scaleIngredient("1 (14 oz) can tomatoes", 2), "2 (14 oz) can tomatoes");
  for (const line of ["Salt to taste", "2% milk", "1/0 cup nothing"]) assert.equal(scaleIngredient(line, 2), line);
  assert.equal(scaleIngredient("0.333 cup milk", 1), "0.333 cup milk");
  assert.equal(scaleIngredient("1 tsp salt", 0.1), "0.1 tsp salt");
});

test("a recipe needs a name, servings and an ingredient", () => {
  const recipe = { title: "Adobo", servings: 4, ingredients: ["1 kg chicken"], steps: [] };
  assert.equal(recipeValidation(recipe), null);
  assert.ok(recipeValidation({ ...recipe, title: " " }));
  assert.ok(recipeValidation({ ...recipe, servings: 0 }));
  assert.ok(recipeValidation({ ...recipe, ingredients: [] }));
  assert.ok(recipeValidation({ ...recipe, steps: ["x".repeat(501)] }));
  assert.deepEqual(recipeLines(" one \n\n two"), ["one", "two"]);
});

test("search needs every word in the name, in any order", () => {
  assert.equal(matchesRecipe("Creamy Garlic Chicken", "chicken gar"), true);
  assert.equal(matchesRecipe("Creamy Garlic Chicken", "beef"), false);
  assert.equal(matchesRecipe("Anything", "  "), true);
});

test("provider replies are read safely when fields are missing", () => {
  const full = readSpoonacularRecipe({
    id: 7, title: "Mac &amp; Cheese", image: "http://img.spoonacular.com/7.jpg", servings: 2, readyInMinutes: 45,
    extendedIngredients: [{ original: "2 cups  pasta" }, { name: "cheese" }, {}],
    analyzedInstructions: [{ steps: [{ step: "Boil." }, { step: "" }] }, { steps: [{ step: "Mix." }] }],
    nutrition: { nutrients: [{ name: "Calories", amount: 400.6 }, { name: "Sodium", amount: 210 }] },
    sourceName: "A Blog", sourceUrl: "javascript:alert(1)",
  });
  assert.equal(full.recipeId, 7);
  assert.equal(full.details.title, "Mac & Cheese");
  assert.equal(full.details.image, "https://img.spoonacular.com/7.jpg");
  assert.deepEqual(full.details.ingredients, ["2 cups pasta", "cheese"]);
  assert.deepEqual(full.details.steps, ["Boil.", "Mix."]);
  assert.equal(full.details.calories, 401);
  assert.equal(full.details.sourceUrl, null);
  const sparse = readSpoonacularRecipe({ id: 8, title: "Toast", extendedIngredients: [{ original: "bread" }], instructions: "<ol><li>Cut.</li><li>Toast.</li></ol>" });
  assert.deepEqual(sparse.details.steps, ["Cut.", "Toast."]);
  assert.equal(sparse.details.calories, null);
  for (const bad of [null, {}, { id: 1, title: "No ingredients" }, { id: "1", title: "x" }]) assert.equal(readSpoonacularRecipe(bad), null);
});

test("the daily recipe is fetched once, even when people arrive together", async () => {
  const store = memoryStore();
  const source = provider({ recipe: { recipeId: 1, details: details("One") }, points: 1.51 });
  const load = () => ensureDaily(store, source, () => NOW, async () => {});
  const [first, second] = await Promise.all([load(), load()]);
  await load();
  assert.equal(source.calls.random, 1);
  assert.equal(first.daily.title, "One");
  assert.equal(second.daily.title, "One");
  assert.equal(first.day, "2026-12-16");
});

test("a failed daily fetch shows the latest past recipe and waits before trying again", async () => {
  const store = memoryStore({ catalog: [{ recipeId: 3, title: "Older", day: "2026-12-10" }, { recipeId: 4, title: "Newer", day: "2026-12-14" }] });
  const source = provider({ recipe: null, points: 0 });
  const at = (now) => ensureDaily(store, source, () => now, async () => {});
  assert.equal((await at(NOW)).daily.title, "Newer");
  await at(NOW + RETRY_MS - 1);
  assert.equal(source.calls.random, 1);
  await at(NOW + RETRY_MS);
  assert.equal(source.calls.random, 2);
  assert.equal(store.usage.total, 0);
});

test("a cached recipe is used for an hour, then refreshed", async () => {
  const store = memoryStore({ cache: { 1: { details: details("Old"), fetchedAt: NOW } } });
  const source = provider({ recipe: { recipeId: 1, details: details("New") }, points: 1.1 });
  assert.equal((await openRecipe(store, source, "me", 1, () => NOW + FRESH_MS - 1)).title, "Old");
  assert.equal(source.calls.byId, 0);
  assert.equal((await openRecipe(store, source, "me", 1, () => NOW + FRESH_MS)).title, "New");
  assert.equal(source.calls.byId, 1);
  assert.equal(Math.round(store.usage.people.me * 100) / 100, 1.1);
});

test("an old cached recipe is still shown when it can't be refreshed", async () => {
  const later = NOW + 30 * 24 * FRESH_MS;
  const cache = () => ({ 1: { details: details("Old"), fetchedAt: NOW } });
  const good = provider({ recipe: { recipeId: 1, details: details("New") }, points: 1 });
  const failing = provider({ recipe: null, points: 0 });
  const throwing = { random: async () => { throw new Error("down"); }, byId: async () => { throw new Error("down"); } };
  assert.equal((await openRecipe(memoryStore({ cache: cache() }), failing, "me", 1, () => later)).title, "Old");
  assert.equal((await openRecipe(memoryStore({ cache: cache() }), throwing, "me", 1, () => later)).title, "Old");
  assert.equal((await openRecipe(memoryStore({ cache: cache() }), null, "me", 1, () => later)).title, "Old");
  assert.equal((await openRecipe(memoryStore({ cache: cache(), usage: { total: 45, people: {} } }), good, "me", 1, () => later)).title, "Old");
  assert.equal((await openRecipe(memoryStore({ cache: cache(), usage: { total: 15, people: { me: 15 } } }), good, "me", 1, () => later)).title, "Old");
  assert.equal(good.calls.byId, 0);
  assert.equal((await openRecipe(memoryStore({ cache: cache(), usage: { total: 15, people: { me: 15 } } }), good, "you", 1, () => later)).title, "New");
});

test("a recipe the app never showed is not fetched", async () => {
  const source = provider({ recipe: { recipeId: 9, details: details("Nine") }, points: 1 });
  assert.equal(await openRecipe(memoryStore(), source, "me", 9, () => NOW), null);
  assert.equal(source.calls.byId, 0);
  assert.equal(utcDay(Date.UTC(2026, 11, 15, 23, 59)), "2026-12-15");
});
