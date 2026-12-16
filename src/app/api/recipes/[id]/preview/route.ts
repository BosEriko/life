import { readPublicRecipe } from "@/lib/public-recipe";
import { recipePreviewHtml } from "@/lib/recipe-share";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const recipe = await readPublicRecipe(id);
    return new Response(recipePreviewHtml(id, recipe), {
      status: recipe ? 200 : 404,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Could not build recipe preview", error);
    return new Response("Could not load this recipe.", { status: 503 });
  }
}
