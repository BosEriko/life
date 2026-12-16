import type { User } from "firebase/auth";
import type { CatalogRecipe, RecipeDetails, SharedRecipe } from "@/lib/recipes";

export type RecipeFeed = { day: string; daily: CatalogRecipe | null; catalog: CatalogRecipe[] };

async function get<T>(user: User | null, path: string): Promise<T | null> {
  const response = await fetch(path, user ? { headers: { Authorization: `Bearer ${await user.getIdToken()}` } } : undefined);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return (await response.json()) as T;
}

export function fetchRecipeFeed(user: User) {
  return get<RecipeFeed>(user, "/api/recipes");
}

export async function fetchRecipeDetails(user: User | null, recipeId: number) {
  return (await get<{ recipe: RecipeDetails }>(user, `/api/recipes/${recipeId}`))?.recipe ?? null;
}

export async function fetchSharedRecipe(id: string) {
  return (await get<{ recipe: SharedRecipe }>(null, `/api/recipes/${encodeURIComponent(id)}`))?.recipe ?? null;
}

export async function setRecipeShared(user: User, id: string, shared: boolean) {
  const response = await fetch(`/api/recipes/${id}`, { method: shared ? "POST" : "DELETE", headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
}
