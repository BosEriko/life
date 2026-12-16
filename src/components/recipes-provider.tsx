"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { App } from "antd";
import { useAuth } from "@/components/auth-provider";
import type { SavedRecipe, SeenRecipe, UserRecipe } from "@/lib/recipes";
import { deleteRecipe, saveProviderRecipe, saveSeenRecipe, watchRecipes, watchSeenRecipes } from "@/models/users/recipes";

type Recipes = {
  recipes: UserRecipe[];
  ready: boolean;
  error: boolean;
  savedIds: Set<number>;
  seen: { recipes: SeenRecipe[]; ready: boolean; error: boolean };
  toggleSave: (recipe: Pick<SavedRecipe, "recipeId" | "title" | "image">) => void;
};

const RecipesContext = createContext<Recipes>({ recipes: [], ready: false, error: false, savedIds: new Set(), seen: { recipes: [], ready: false, error: false }, toggleSave: () => {} });

export function useRecipes() {
  return useContext(RecipesContext);
}

export function useRecordSeen(id: string, recipe: Pick<SeenRecipe, "title" | "image"> | null) {
  const { user } = useAuth();
  const { seen } = useRecipes();
  const title = recipe?.title;
  const image = recipe?.image ?? null;
  const unseen = seen.ready && !seen.error && !seen.recipes.some((item) => item.id === id);

  useEffect(() => {
    if (!user || !unseen || !title) return;
    void saveSeenRecipe(user.uid, { id, title, image }).catch(() => {});
  }, [user, unseen, id, title, image]);
}

export function RecipesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [state, setState] = useState<{ uid: string; rows: UserRecipe[]; error: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    return watchRecipes(user.uid, (rows) => setState({ uid: user.uid, rows, error: false }), () => setState({ uid: user.uid, rows: [], error: true }));
  }, [user]);

  const [seenState, setSeenState] = useState<{ uid: string; rows: SeenRecipe[]; error: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    return watchSeenRecipes(user.uid, (rows) => setSeenState({ uid: user.uid, rows, error: false }), () => setSeenState({ uid: user.uid, rows: [], error: true }));
  }, [user]);

  const value = useMemo<Recipes>(() => {
    const current = user && state?.uid === user.uid ? state : null;
    const recipes = current?.rows ?? [];
    const currentSeen = user && seenState?.uid === user.uid ? seenState : null;
    const savedIds = new Set(recipes.flatMap((recipe) => (recipe.kind === "saved" ? [recipe.recipeId] : [])));
    return {
      recipes,
      ready: !!current,
      error: current?.error ?? false,
      savedIds,
      seen: { recipes: currentSeen?.rows ?? [], ready: !!currentSeen, error: currentSeen?.error ?? false },
      toggleSave: (recipe) => {
        if (!user) return;
        if (savedIds.has(recipe.recipeId)) void deleteRecipe(user.uid, `spoonacular-${recipe.recipeId}`).catch(() => message.error("Could not remove the recipe."));
        else void saveProviderRecipe(user.uid, recipe).catch(() => message.error("Could not save the recipe."));
      },
    };
  }, [user, state, seenState, message]);

  return <RecipesContext.Provider value={value}>{children}</RecipesContext.Provider>;
}
