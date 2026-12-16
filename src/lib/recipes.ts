export type Nutrient = { name: string; amount: number; unit: string; percent: number | null };
export type Measure = { amount: number; unit: string };
export type IngredientItem = { name: string; text: string; metric: Measure | null; us: Measure | null };

export type RecipeExtra = {
  summary: string;
  prepMinutes: number | null;
  cookMinutes: number | null;
  tags: string[];
  cuisines: string[];
  dishTypes: string[];
  occasions: string[];
  healthScore: number | null;
  score: number | null;
  likes: number | null;
  smartPoints: number | null;
  costPerServing: number | null;
  license: string | null;
  equipment: string[];
  ingredientItems: IngredientItem[];
  nutrients: Nutrient[];
  properties: Nutrient[];
  flavonoids: Nutrient[];
  ingredientNutrition: { name: string; nutrients: Nutrient[] }[];
  breakdown: { protein: number; fat: number; carbs: number } | null;
  servingWeight: Measure | null;
  wine: { wines: string[]; text: string } | null;
  taste: { name: string; amount: number }[] | null;
};

export type RecipeDetails = {
  title: string;
  image: string | null;
  servings: number | null;
  minutes: number | null;
  ingredients: string[];
  steps: string[];
  calories: number | null;
  sodium: number | null;
  sourceName: string | null;
  sourceUrl: string | null;
  extra?: RecipeExtra;
};

export type CatalogRecipe = { recipeId: number; title: string; image: string | null; minutes: number | null; calories: number | null; day: string };

export type OwnRecipe = {
  id: string;
  kind: "own";
  title: string;
  servings: number;
  minutes: number | null;
  ingredients: string[];
  steps: string[];
  calories: number | null;
  sodium: number | null;
  note: string;
  shared: boolean;
  createdAt: string;
};

export type SharedRecipe = RecipeDetails & { note: string };

export type SavedRecipe = { id: string; kind: "saved"; recipeId: number; title: string; image: string | null; savedAt: string };

export type SeenRecipe = { id: string; title: string; image: string | null; seenAt: string };

export function isProviderId(id: string) {
  return /^[1-9]\d{0,11}$/.test(id);
}

export function isOwnId(id: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
}

export function readSeenRecipes(value: unknown): SeenRecipe[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, Partial<SeenRecipe> | null>)
    .flatMap(([id, recipe]): SeenRecipe[] => (recipe && (isProviderId(id) || isOwnId(id)) && typeof recipe.title === "string" ? [{ id, title: recipe.title, image: recipe.image ?? null, seenAt: recipe.seenAt ?? "" }] : []))
    .sort((a, b) => b.seenAt.localeCompare(a.seenAt) || b.id.localeCompare(a.id, "en", { numeric: true }));
}

export type UserRecipe = OwnRecipe | SavedRecipe;

export const RECIPE_LIMITS = { title: 120, lines: 100, line: 500, note: 2000 };

export const RECIPE_TABS = ["cook", "nutrition", "about"] as const;
export type RecipeTab = (typeof RECIPE_TABS)[number];

export function recipeHref(id: string, tab?: RecipeTab) {
  return `/food/recipe/${encodeURIComponent(id)}${tab ? `/${tab}` : ""}`;
}

export function readRecipePath(pathname: string): { id: string; tab: RecipeTab } {
  const [, , , id = "", tab] = pathname.split("/");
  return { id: decodeURIComponent(id), tab: RECIPE_TABS.find((value) => value === tab) ?? "cook" };
}

export function isRecipePath(pathname: string) {
  return pathname.startsWith("/food/recipe/");
}

export function readSharedRecipe(data: Record<string, unknown> | undefined): SharedRecipe | null {
  if (data?.kind !== "own" || data.shared !== true || typeof data.title !== "string") return null;
  const number = (value: unknown) => (typeof value === "number" ? value : null);
  const lines = (value: unknown) => (Array.isArray(value) ? value.filter((line): line is string => typeof line === "string") : []);
  return {
    title: data.title,
    image: null,
    servings: number(data.servings),
    minutes: number(data.minutes),
    ingredients: lines(data.ingredients),
    steps: lines(data.steps),
    calories: number(data.calories),
    sodium: number(data.sodium),
    sourceName: null,
    sourceUrl: null,
    note: typeof data.note === "string" ? data.note : "",
  };
}

export function recipeFacts(minutes: number | null | undefined, calories: number | null | undefined) {
  return [minutes != null && `${minutes} min`, calories != null && `${calories.toLocaleString()} kcal`].filter(Boolean).join(" · ");
}

export function recipeLines(text: string) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean);
}

export function withoutNumbers(lines: string[]) {
  return lines.map((line) => line.replace(/^\s*(?:step\s*\d{1,2}\s*[.):-]?|\d{1,2}\s*[.)](?!\d))\s*/i, "")).filter(Boolean);
}

export function recipeValidation(recipe: Pick<OwnRecipe, "title" | "servings" | "ingredients" | "steps">) {
  if (!recipe.title.trim()) return "Give your recipe a name.";
  if (!Number.isInteger(recipe.servings) || recipe.servings < 1 || recipe.servings > 100) return "Servings must be between 1 and 100.";
  if (recipe.ingredients.length === 0) return "Add at least one ingredient.";
  if (recipe.ingredients.length > RECIPE_LIMITS.lines || recipe.steps.length > RECIPE_LIMITS.lines) return `Use up to ${RECIPE_LIMITS.lines} ingredients and ${RECIPE_LIMITS.lines} steps.`;
  if ([...recipe.ingredients, ...recipe.steps].some((line) => line.length > RECIPE_LIMITS.line)) return `Keep each line under ${RECIPE_LIMITS.line} characters.`;
  return null;
}

export function matchesRecipe(title: string, search: string) {
  const name = title.toLowerCase();
  return search.toLowerCase().split(/\s+/).filter(Boolean).every((word) => name.includes(word));
}

const FRACTION_SIGNS: Record<string, number> = { "¼": 1 / 4, "½": 1 / 2, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8 };
const FRACTIONS: [number, string][] = [[1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"], [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"]];
const NUMBER = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?\s*[¼½¾⅓⅔⅛⅜⅝⅞]|[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?`;
const LEADING_AMOUNT = new RegExp(String.raw`^((?:about|approx\.?|approximately|around)\s+)?(${NUMBER})(?:(\s*(?:-|–|to)\s*)(${NUMBER}))?(?![\d.%/])`, "i");

function readAmount(text: string) {
  const sign = /[¼½¾⅓⅔⅛⅜⅝⅞]/.exec(text);
  if (sign) return (Number.parseFloat(text) || 0) + FRACTION_SIGNS[sign[0]];
  const fraction = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(text.trim());
  if (!fraction) return Number(text);
  return Number(fraction[3]) === 0 ? NaN : Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]);
}

export function formatAmount(amount: number) {
  if (amount >= 10) return String(Math.round(amount));
  const whole = Math.floor(amount + 0.02);
  const rest = amount - whole;
  if (Math.abs(rest) <= 0.02 && whole > 0) return String(whole);
  const near = FRACTIONS.find(([value]) => Math.abs(value - rest) <= 0.02);
  if (near) return whole > 0 ? `${whole} ${near[1]}` : near[1];
  return String(Number(amount.toPrecision(2)));
}

export function scaleIngredient(line: string, factor: number) {
  if (factor === 1 || !Number.isFinite(factor) || factor <= 0) return line;
  const match = LEADING_AMOUNT.exec(line);
  if (!match) return line;
  const first = readAmount(match[2]);
  const second = match[4] === undefined ? null : readAmount(match[4]);
  if (!Number.isFinite(first) || (second !== null && !Number.isFinite(second))) return line;
  const scaled = formatAmount(first * factor) + (second === null ? "" : match[3] + formatAmount(second * factor));
  return (match[1] ?? "") + scaled + line.slice(match[0].length);
}

export function measuredIngredient(item: IngredientItem, system: "metric" | "us", factor: number) {
  const measure = item[system];
  if (!measure || measure.unit.toLowerCase().startsWith("serving")) return scaleIngredient(item.text, factor);
  return [formatAmount(measure.amount * factor), measure.unit, item.name].filter(Boolean).join(" ");
}
