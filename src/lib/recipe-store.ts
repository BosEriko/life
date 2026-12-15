import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";
import { canSpend, claimState, isFresh, type Attempt, type ProviderRecipe, type RecipeStore, type Usage } from "@/lib/recipe-cache";
import type { CatalogRecipe, RecipeDetails } from "@/lib/recipes";

const MAX_RAW_BYTES = 700_000;

function attemptOf(data: FirebaseFirestore.DocumentData | undefined): Attempt {
  return { claimedAt: data?.claimedAt ?? null, failedAt: data?.failedAt ?? null };
}

export function recipeStore(): RecipeStore {
  const db = getAdminDb();
  const cache = (id: number) => db.collection("recipeCache").doc(String(id));
  const daily = (day: string) => db.collection("recipeDaily").doc(day);
  const usage = (day: string) => db.collection("recipeUsage").doc(day);
  const cacheRow = ({ details, raw }: ProviderRecipe, complete: boolean, now: number) => {
    const json = JSON.stringify(raw);
    return { details: JSON.stringify(details), raw: Buffer.byteLength(json) < MAX_RAW_BYTES ? json : null, complete, fetchedAt: now, claimedAt: null, failedAt: null };
  };

  return {
    async cached(id) {
      const data = (await cache(id).get()).data();
      if (!data?.details) return null;
      return {
        details: (typeof data.details === "string" ? JSON.parse(data.details) : data.details) as RecipeDetails,
        raw: typeof data.raw === "string" ? JSON.parse(data.raw) : {},
        complete: data.complete === true,
        fetchedAt: data.fetchedAt as number,
      };
    },
    async catalog() {
      const years = await db.collection("recipeCatalog").get();
      const newest = new Map<number, CatalogRecipe>();
      for (const year of years.docs) {
        for (const entry of Object.values((year.data().recipes ?? {}) as Record<string, CatalogRecipe>)) {
          const known = newest.get(entry.recipeId);
          if (!known || entry.day > known.day) newest.set(entry.recipeId, entry);
        }
      }
      return [...newest.values()];
    },
    claimDaily(day, now) {
      return db.runTransaction(async (transaction) => {
        const data = (await transaction.get(daily(day))).data();
        if (data?.recipeId) return "done";
        const state = claimState(attemptOf(data), now);
        if (state === "won") transaction.set(daily(day), { claimedAt: now, failedAt: null });
        return state;
      });
    },
    async releaseDaily(day, failedAt) {
      await daily(day).set({ claimedAt: null, failedAt });
    },
    async finishDaily(day, recipe, now) {
      const { recipeId, details } = recipe;
      const entry: CatalogRecipe = { recipeId, title: details.title, image: details.image, minutes: details.minutes, calories: details.calories, day };
      const batch = db.batch();
      batch.set(cache(recipeId), cacheRow(recipe, false, now));
      batch.set(db.collection("recipeCatalog").doc(day.slice(0, 4)), { recipes: { [recipeId]: entry } }, { merge: true });
      batch.set(daily(day), { recipeId, claimedAt: null, failedAt: null });
      await batch.commit();
      const days = await db.collection("recipeUsage").listDocuments();
      await Promise.all(days.filter((ref) => ref.id < day).map((ref) => ref.delete())).catch(() => {});
    },
    claimRefresh(id, now) {
      return db.runTransaction(async (transaction) => {
        const data = (await transaction.get(cache(id))).data();
        if (data && isFresh({ complete: data.complete === true, fetchedAt: data.fetchedAt }, now)) return "done";
        const state = claimState(attemptOf(data), now);
        if (state === "won") transaction.update(cache(id), { claimedAt: now, failedAt: null });
        return state;
      });
    },
    async releaseRefresh(id, failedAt) {
      await cache(id).update({ claimedAt: null, failedAt });
    },
    async finishRefresh(id, recipe, now) {
      await cache(id).set(cacheRow(recipe, true, now));
    },
    reserve(day, uid, points) {
      return db.runTransaction(async (transaction) => {
        const data = (await transaction.get(usage(day))).data();
        const used: Usage = { total: data?.total ?? 0, people: data?.people ?? {} };
        if (!canSpend(used, uid, points)) return false;
        transaction.set(usage(day), { total: FieldValue.increment(points), ...(uid ? { people: { [uid]: FieldValue.increment(points) } } : {}) }, { merge: true });
        return true;
      });
    },
    async settle(day, uid, difference) {
      await usage(day).set({ total: FieldValue.increment(difference), ...(uid ? { people: { [uid]: FieldValue.increment(difference) } } : {}) }, { merge: true });
    },
  };
}
