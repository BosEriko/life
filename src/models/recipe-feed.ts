import type { User } from "firebase/auth";
import type { CatalogRecipe, RecipeDetails } from "@/lib/recipes";

export type RecipeFeed = { day: string; daily: CatalogRecipe | null; catalog: CatalogRecipe[] };

async function get<T>(user: User, path: string): Promise<T | null> {
  const token = await user.getIdToken();
  const response = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return (await response.json()) as T;
}

export function fetchRecipeFeed(user: User) {
  return get<RecipeFeed>(user, "/api/recipes");
}

export async function fetchRecipeDetails(user: User, recipeId: number) {
  return (await get<{ recipe: RecipeDetails }>(user, `/api/recipes/${recipeId}`))?.recipe ?? null;
}
