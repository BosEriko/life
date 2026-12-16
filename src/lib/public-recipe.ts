import { getAdminDb } from "@/lib/firebase-admin";
import { openRecipe } from "@/lib/recipe-cache";
import { recipeStore } from "@/lib/recipe-store";
import { isOwnId, isProviderId, readSharedRecipe, type RecipeDetails } from "@/lib/recipes";

export const sharedRef = (id: string) => getAdminDb().collection("sharedRecipes").doc(id);
export const ownRef = (uid: string, id: string) => getAdminDb().collection("users").doc(uid).collection("recipes").doc(id);

export async function readPublicRecipe(id: string): Promise<RecipeDetails | null> {
  if (isProviderId(id)) return openRecipe(recipeStore(), null, "", Number(id));
  if (!isOwnId(id)) return null;
  const owner = (await sharedRef(id).get()).get("uid");
  if (typeof owner !== "string") return null;
  return readSharedRecipe((await ownRef(owner, id).get()).data());
}
