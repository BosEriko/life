import type { IngredientItem, Measure, Nutrient, RecipeExtra } from "@/lib/recipes";
import type { ProviderRecipe, ProviderReply, RecipeProvider } from "@/lib/recipe-cache";

const BASE_URL = "https://api.spoonacular.com";
const TIMEOUT_MS = 5000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", deg: "°", frac12: "½", frac14: "¼", frac34: "¾" };

function text(value: unknown) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (match, code) => (Number(code) <= 0x10ffff ? String.fromCodePoint(Number(code)) : match))
    .replace(/&([a-z]+\d*);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match)
    .replace(/\s+/g, " ")
    .trim();
}

function webUrl(value: unknown) {
  return typeof value === "string" && /^https?:\/\//i.test(value) ? value : null;
}

function wholeNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

type Data = Record<string, unknown>;

function record(value: unknown): Data {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : {};
}

function records(value: unknown): Data[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function names(value: unknown) {
  return Array.isArray(value) ? [...new Set(value.map(text).filter(Boolean))] : [];
}

function amountOf(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
}

function nutrients(value: unknown): Nutrient[] {
  return records(value).flatMap((item) => {
    const name = text(item.name);
    const amount = amountOf(item.amount);
    return name && amount !== null ? [{ name, amount, unit: text(item.unit), percent: amountOf(item.percentOfDailyNeeds) }] : [];
  });
}

function measure(value: unknown): Measure | null {
  const data = record(value);
  const amount = amountOf(data.amount);
  return amount ? { amount, unit: text(data.unitShort) || text(data.unit) } : null;
}

const FLAGS: [string, string][] = [["vegetarian", "Vegetarian"], ["vegan", "Vegan"], ["glutenFree", "Gluten free"], ["dairyFree", "Dairy free"], ["ketogenic", "Ketogenic"], ["lowFodmap", "Low FODMAP"], ["whole30", "Whole30"], ["sustainable", "Sustainable"], ["veryHealthy", "Very healthy"], ["cheap", "Low cost"], ["veryPopular", "Very popular"]];
const TASTES = ["sweetness", "saltiness", "sourness", "bitterness", "savoriness", "fattiness"];

function capitalized(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function readExtra(data: Data): RecipeExtra {
  const nutrition = record(data.nutrition);
  const breakdown = record(nutrition.caloricBreakdown);
  const shares = [breakdown.percentProtein, breakdown.percentFat, breakdown.percentCarbs].map(amountOf);
  const wine = record(data.winePairing);
  const wines = names(wine.pairedWines);
  const wineText = text(wine.pairingText);
  const taste = record(data.taste);
  const tastes = TASTES.flatMap((name) => {
    const amount = amountOf(taste[name]);
    return amount === null ? [] : [{ name: capitalized(name), amount: Math.min(100, Math.round(amount)) }];
  });
  const price = amountOf(data.pricePerServing);
  const tags = new Map([...FLAGS.filter(([key]) => data[key] === true).map(([, label]) => label), ...names(data.diets).map(capitalized)].map((tag) => [tag.toLowerCase().replace(/[^a-z0-9]/g, ""), tag]));
  return {
    summary: text(data.summary).replace(/\s*(?:If you like this recipe,|Similar recipes |Users who liked this recipe ).*$/, ""),
    prepMinutes: wholeNumber(data.preparationMinutes),
    cookMinutes: wholeNumber(data.cookingMinutes),
    tags: [...tags.values()],
    cuisines: names(data.cuisines).map(capitalized),
    dishTypes: names(data.dishTypes).map(capitalized),
    occasions: names(data.occasions).map(capitalized),
    healthScore: wholeNumber(data.healthScore),
    score: wholeNumber(data.spoonacularScore),
    likes: wholeNumber(data.aggregateLikes),
    smartPoints: wholeNumber(data.weightWatcherSmartPoints),
    costPerServing: price ? Math.round(price) / 100 : null,
    license: text(data.license) || null,
    equipment: [...new Set(records(data.analyzedInstructions).flatMap((group) => records(group.steps)).flatMap((step) => records(step.equipment)).map((item) => capitalized(text(item.name))).filter(Boolean))],
    ingredientItems: records(data.extendedIngredients).flatMap((item): IngredientItem[] => {
      const original = text(item.original) || text(item.name);
      const measures = record(item.measures);
      return original ? [{ name: text(item.name) || original, text: original, metric: measure(measures.metric), us: measure(measures.us) }] : [];
    }),
    nutrients: nutrients(nutrition.nutrients),
    properties: nutrients(nutrition.properties),
    flavonoids: nutrients(nutrition.flavonoids).filter((item) => item.amount > 0),
    ingredientNutrition: records(nutrition.ingredients).flatMap((item) => (text(item.name) ? [{ name: text(item.name), nutrients: nutrients(item.nutrients) }] : [])),
    breakdown: shares[0] !== null && shares[1] !== null && shares[2] !== null ? { protein: shares[0], fat: shares[1], carbs: shares[2] } : null,
    servingWeight: measure(nutrition.weightPerServing),
    wine: wines.length > 0 || wineText ? { wines: wines.map(capitalized), text: wineText } : null,
    taste: tastes.length > 0 ? tastes : null,
  };
}

export function readSpoonacularRecipe(value: unknown): ProviderRecipe | null {
  const data = record(value);
  const title = text(data.title);
  if (!Number.isSafeInteger(data.id) || (data.id as number) <= 0 || !title) return null;
  const ingredients = (Array.isArray(data.extendedIngredients) ? data.extendedIngredients : [])
    .map((item) => text(item?.original) || text(item?.name))
    .filter(Boolean);
  if (ingredients.length === 0) return null;
  const analyzed = (Array.isArray(data.analyzedInstructions) ? data.analyzedInstructions : [])
    .flatMap((group) => (Array.isArray(group?.steps) ? group.steps : []))
    .map((item) => text(item?.step))
    .filter(Boolean);
  const written = typeof data.instructions === "string" ? data.instructions.split(/<\/li>|<\/p>|<br\s*\/?>|\n/i).map(text).filter(Boolean) : [];
  const extra = readExtra(data);
  const total = (name: string) => { const found = extra.nutrients.find((item) => item.name === name); return found ? Math.round(found.amount) : null; };
  return {
    recipeId: data.id as number,
    raw: data,
    details: {
      title,
      image: webUrl(data.image)?.replace(/^http:/i, "https:") ?? null,
      servings: wholeNumber(data.servings),
      minutes: wholeNumber(data.readyInMinutes),
      ingredients,
      steps: analyzed.length > 0 ? analyzed : written,
      calories: total("Calories"),
      sodium: total("Sodium"),
      sourceName: text(data.sourceName) || text(data.creditsText) || null,
      sourceUrl: webUrl(data.sourceUrl),
      extra,
    },
  };
}

async function call(apiKey: string, path: string, pick: (body: unknown) => unknown): Promise<ProviderReply> {
  let points: number | null = 0;
  try {
    const response = await fetch(`${BASE_URL}/${path}`, { headers: { "x-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    const reported = Number.parseFloat(response.headers.get("x-api-quota-request") ?? "");
    points = Number.isFinite(reported) && reported >= 0 ? reported : response.ok ? null : 0;
    if (!response.ok) {
      console.error(`Spoonacular answered ${response.status}`);
      return { recipe: null, points };
    }
    return { recipe: readSpoonacularRecipe(pick(await response.json())), points };
  } catch (error) {
    console.error("Spoonacular request failed", error instanceof Error ? error.name : "");
    return { recipe: null, points };
  }
}

export function spoonacularProvider(): RecipeProvider | null {
  const apiKey = process.env.SPOONACULAR_API_KEY;
  if (!apiKey) return null;
  return {
    random: () => call(apiKey, "recipes/random?number=1&includeNutrition=true&include-tags=main%20course", (body) => (body as { recipes?: unknown[] } | null)?.recipes?.[0]),
    byId: (id, everything) => call(apiKey, `recipes/${id}/information?includeNutrition=true${everything ? "&addWinePairing=true&addTasteData=true" : ""}`, (body) => body),
  };
}
