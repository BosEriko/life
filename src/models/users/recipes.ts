import { collection, deleteDoc, doc, onSnapshot, setDoc, type DocumentData, type QueryDocumentSnapshot } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import type { OwnRecipe, SavedRecipe, UserRecipe } from "@/lib/recipes";

function recipesCollection(uid: string) {
  return collection(getFirebaseDb(), "users", uid, "recipes");
}

export function mapRecipeDoc(snap: QueryDocumentSnapshot<DocumentData>): UserRecipe {
  const data = snap.data();
  if (data.kind === "saved") {
    return { id: snap.id, kind: "saved", recipeId: data.recipeId ?? 0, title: data.title ?? "", image: data.image ?? null, savedAt: data.savedAt ?? "" };
  }
  return {
    id: snap.id,
    kind: "own",
    title: data.title ?? "",
    servings: data.servings ?? 1,
    minutes: data.minutes ?? null,
    ingredients: data.ingredients ?? [],
    steps: data.steps ?? [],
    calories: data.calories ?? null,
    sodium: data.sodium ?? null,
    note: data.note ?? "",
    createdAt: data.createdAt ?? "",
  };
}

export function watchRecipes(uid: string, onChange: (recipes: UserRecipe[]) => void, onError: (error: Error) => void) {
  return onSnapshot(recipesCollection(uid), (snapshot) => onChange(snapshot.docs.map(mapRecipeDoc)), onError);
}

export function saveOwnRecipe(uid: string, { id, ...recipe }: OwnRecipe) {
  return setDoc(doc(recipesCollection(uid), id), recipe);
}

export function saveProviderRecipe(uid: string, recipe: Pick<SavedRecipe, "recipeId" | "title" | "image">) {
  return setDoc(doc(recipesCollection(uid), `spoonacular-${recipe.recipeId}`), {
    kind: "saved",
    recipeId: recipe.recipeId,
    title: recipe.title,
    image: recipe.image,
    savedAt: new Date().toISOString(),
  });
}

export function deleteRecipe(uid: string, id: string) {
  return deleteDoc(doc(recipesCollection(uid), id));
}
