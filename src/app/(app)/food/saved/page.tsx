import { PageHeading } from "@/components/page-heading";
import { RecipeList } from "@/components/recipe-list";

export default function SavedRecipesPage() {
  return (
    <>
      <PageHeading title="Saved" subtitle="Recipes you chose to keep." />
      <RecipeList view="saved" />
    </>
  );
}
