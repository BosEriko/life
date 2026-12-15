import { uidFromRequest } from "@/lib/api-auth";
import { openRecipe } from "@/lib/recipe-cache";
import { recipeStore } from "@/lib/recipe-store";
import { spoonacularProvider } from "@/lib/spoonacular";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const uid = await uidFromRequest(request);
  if (!uid) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[1-9]\d{0,11}$/.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const recipe = await openRecipe(recipeStore(), spoonacularProvider(), uid, Number(id));
    return recipe ? Response.json({ recipe }) : Response.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    console.error("Could not load recipe", error);
    return Response.json({ error: "Could not load this recipe." }, { status: 503 });
  }
}
