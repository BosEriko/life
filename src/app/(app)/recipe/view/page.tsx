import { Suspense } from "react";
import { RecipeView } from "@/components/recipe-view";

export default function RecipeViewPage() {
  return (
    <Suspense>
      <RecipeView />
    </Suspense>
  );
}
