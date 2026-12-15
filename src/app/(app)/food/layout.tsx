import { RecipesProvider } from "@/components/recipes-provider";

export default function FoodLayout({ children }: LayoutProps<"/food">) {
  return <RecipesProvider>{children}</RecipesProvider>;
}
