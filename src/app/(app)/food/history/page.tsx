import { PageHeading } from "@/components/page-heading";
import { RecipeList } from "@/components/recipe-list";

export default function HistoryRecipesPage() {
  return (
    <>
      <PageHeading title="History" subtitle="Every recipe of the day you have seen." />
      <RecipeList view="history" />
    </>
  );
}
