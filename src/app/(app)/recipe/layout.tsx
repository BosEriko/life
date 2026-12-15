import { RecipesProvider } from "@/components/recipes-provider";

export default function RecipeLayout({ children }: LayoutProps<"/recipe">) {
  return <RecipesProvider>{children}</RecipesProvider>;
}
