import type { RecipeDetails } from "@/lib/recipes";
import type { ProviderReply, RecipeProvider } from "@/lib/recipe-cache";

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

function nutrient(data: Record<string, unknown>, name: string) {
  const nutrients = (data.nutrition as { nutrients?: unknown } | null | undefined)?.nutrients;
  if (!Array.isArray(nutrients)) return null;
  const amount = nutrients.find((item) => item?.name === name)?.amount;
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : null;
}

export function readSpoonacularRecipe(value: unknown): { recipeId: number; details: RecipeDetails } | null {
  const data = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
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
  return {
    recipeId: data.id as number,
    details: {
      title,
      image: webUrl(data.image)?.replace(/^http:/i, "https:") ?? null,
      servings: wholeNumber(data.servings),
      minutes: wholeNumber(data.readyInMinutes),
      ingredients,
      steps: analyzed.length > 0 ? analyzed : written,
      calories: nutrient(data, "Calories"),
      sodium: nutrient(data, "Sodium"),
      sourceName: text(data.sourceName) || text(data.creditsText) || null,
      sourceUrl: webUrl(data.sourceUrl),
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
    byId: (id) => call(apiKey, `recipes/${id}/information?includeNutrition=true`, (body) => body),
  };
}
