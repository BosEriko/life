"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { App } from "antd";
import { useAuth } from "@/components/auth-provider";
import type { SavedRecipe, UserRecipe } from "@/lib/recipes";
import { deleteRecipe, saveProviderRecipe, watchRecipes } from "@/models/users/recipes";

type Recipes = {
  recipes: UserRecipe[];
  ready: boolean;
  error: boolean;
  savedIds: Set<number>;
  toggleSave: (recipe: Pick<SavedRecipe, "recipeId" | "title" | "image">) => void;
};

const RecipesContext = createContext<Recipes>({ recipes: [], ready: false, error: false, savedIds: new Set(), toggleSave: () => {} });

export function useRecipes() {
  return useContext(RecipesContext);
}

export function RecipesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [state, setState] = useState<{ uid: string; rows: UserRecipe[]; error: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    return watchRecipes(user.uid, (rows) => setState({ uid: user.uid, rows, error: false }), () => setState({ uid: user.uid, rows: [], error: true }));
  }, [user]);

  const value = useMemo<Recipes>(() => {
    const current = user && state?.uid === user.uid ? state : null;
    const recipes = current?.rows ?? [];
    const savedIds = new Set(recipes.flatMap((recipe) => (recipe.kind === "saved" ? [recipe.recipeId] : [])));
    return {
      recipes,
      ready: !!current,
      error: current?.error ?? false,
      savedIds,
      toggleSave: (recipe) => {
        if (!user) return;
        if (savedIds.has(recipe.recipeId)) void deleteRecipe(user.uid, `spoonacular-${recipe.recipeId}`).catch(() => message.error("Could not remove the recipe."));
        else void saveProviderRecipe(user.uid, recipe).catch(() => message.error("Could not save the recipe."));
      },
    };
  }, [user, state, message]);

  return <RecipesContext.Provider value={value}>{children}</RecipesContext.Provider>;
}
