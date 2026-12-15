import type { CatalogRecipe, RecipeDetails } from "@/lib/recipes";

export const FRESH_MS = 60 * 60 * 1000;
export const RETRY_MS = 10 * 60 * 1000;
export const CLAIM_MS = 15 * 1000;
export const DAILY_POINTS = 45;
export const PERSON_POINTS = 15;
const RANDOM_COST = 1.51;
const DETAILS_COST = 1.1;
const EVERYTHING_COST = 2.6;
const WAIT_STEPS = 6;

export type ProviderRecipe = { recipeId: number; details: RecipeDetails; raw: Record<string, unknown> };
export type ProviderReply = { recipe: ProviderRecipe | null; points: number | null };
export type RecipeProvider = { random: () => Promise<ProviderReply>; byId: (id: number, everything: boolean) => Promise<ProviderReply> };

export type Attempt = { claimedAt: number | null; failedAt: number | null };
export type Claim = "won" | "busy" | "waiting" | "done";
export type CachedRecipe = { details: RecipeDetails; raw: Record<string, unknown>; complete: boolean; fetchedAt: number };
export type Usage = { total: number; people: Record<string, number> };

export type RecipeStore = {
  cached: (id: number) => Promise<CachedRecipe | null>;
  catalog: () => Promise<CatalogRecipe[]>;
  claimDaily: (day: string, now: number) => Promise<Claim>;
  releaseDaily: (day: string, failedAt: number | null) => Promise<void>;
  finishDaily: (day: string, recipe: ProviderRecipe, now: number) => Promise<void>;
  claimRefresh: (id: number, now: number) => Promise<Claim>;
  releaseRefresh: (id: number, failedAt: number | null) => Promise<void>;
  finishRefresh: (id: number, recipe: ProviderRecipe, now: number) => Promise<void>;
  reserve: (day: string, uid: string | null, points: number) => Promise<boolean>;
  settle: (day: string, uid: string | null, difference: number) => Promise<void>;
};

export function utcDay(now: number) {
  return new Date(now).toISOString().slice(0, 10);
}

export function isFresh({ complete, fetchedAt }: Pick<CachedRecipe, "complete" | "fetchedAt">, now: number) {
  return complete && now - fetchedAt < FRESH_MS;
}

export function withKeptExtras(recipe: ProviderRecipe, cached: CachedRecipe): ProviderRecipe {
  const { extra } = recipe.details;
  return {
    ...recipe,
    details: extra ? { ...recipe.details, extra: { ...extra, wine: extra.wine ?? cached.details.extra?.wine ?? null, taste: extra.taste ?? cached.details.extra?.taste ?? null } } : recipe.details,
    raw: { ...recipe.raw, winePairing: extra?.wine ? recipe.raw.winePairing : cached.raw.winePairing ?? null, taste: extra?.taste ? recipe.raw.taste : cached.raw.taste ?? null },
  };
}

export function claimState(attempt: Attempt, now: number): Claim {
  if (attempt.failedAt !== null && now - attempt.failedAt < RETRY_MS) return "waiting";
  if (attempt.claimedAt !== null && now - attempt.claimedAt < CLAIM_MS) return "busy";
  return "won";
}

export function canSpend(usage: Usage, uid: string | null, points: number) {
  if (usage.total + points > DAILY_POINTS) return false;
  return uid === null || (usage.people[uid] ?? 0) + points <= PERSON_POINTS;
}

async function paidCall(store: RecipeStore, day: string, uid: string | null, estimate: number, request: () => Promise<ProviderReply>) {
  if (!(await store.reserve(day, uid, estimate))) return "limited" as const;
  const reply = await request().catch((): ProviderReply => ({ recipe: null, points: 0 }));
  const difference = (reply.points ?? estimate) - estimate;
  if (difference !== 0) await store.settle(day, uid, difference).catch(() => {});
  return reply.recipe;
}

export async function ensureDaily(store: RecipeStore, provider: RecipeProvider | null, now: () => number = Date.now, sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))) {
  const day = utcDay(now());
  if (provider) {
    let claim = await store.claimDaily(day, now());
    for (let step = 0; claim === "busy" && step < WAIT_STEPS; step += 1) {
      await sleep(1000);
      claim = await store.claimDaily(day, now());
    }
    if (claim === "won") {
      const recipe = await paidCall(store, day, null, RANDOM_COST, provider.random).catch(() => null);
      if (recipe && recipe !== "limited") await store.finishDaily(day, recipe, now());
      else await store.releaseDaily(day, now());
    }
  }
  const catalog = (await store.catalog()).sort((a, b) => b.day.localeCompare(a.day));
  return { day, daily: catalog[0] ?? null, catalog };
}

export async function openRecipe(store: RecipeStore, provider: RecipeProvider | null, uid: string, id: number, now: () => number = Date.now) {
  const cached = await store.cached(id);
  if (!cached) return null;
  if (!provider || isFresh(cached, now())) return cached.details;
  try {
    if ((await store.claimRefresh(id, now())) !== "won") return cached.details;
    const recipe = await paidCall(store, utcDay(now()), uid, cached.complete ? DETAILS_COST : EVERYTHING_COST, () => provider.byId(id, !cached.complete));
    if (recipe === "limited") {
      await store.releaseRefresh(id, null);
      return cached.details;
    }
    if (!recipe || recipe.recipeId !== id) {
      await store.releaseRefresh(id, now());
      return cached.details;
    }
    const merged = withKeptExtras(recipe, cached);
    await store.finishRefresh(id, merged, now());
    return merged.details;
  } catch {
    return cached.details;
  }
}
