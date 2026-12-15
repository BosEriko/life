import { uidFromRequest } from "@/lib/api-auth";
import { ensureDaily } from "@/lib/recipe-cache";
import { recipeStore } from "@/lib/recipe-store";
import { spoonacularProvider } from "@/lib/spoonacular";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const uid = await uidFromRequest(request);
  if (!uid) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await ensureDaily(recipeStore(), spoonacularProvider()));
  } catch (error) {
    console.error("Could not load recipes", error);
    return Response.json({ error: "Could not load recipes." }, { status: 503 });
  }
}
