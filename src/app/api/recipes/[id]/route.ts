import { uidFromRequest } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { ownRef, readPublicRecipe, sharedRef } from "@/lib/public-recipe";
import { openRecipe } from "@/lib/recipe-cache";
import { recipeStore } from "@/lib/recipe-store";
import { isOwnId, isProviderId } from "@/lib/recipes";
import { spoonacularProvider } from "@/lib/spoonacular";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Context = { params: Promise<{ id: string }> };

const PUBLIC_CACHE = { "Cache-Control": "public, max-age=0, s-maxage=300" };
const PRIVATE_CACHE = { "Cache-Control": "private, no-store" };

const notFound = () => Response.json({ error: "Not found" }, { status: 404, headers: PRIVATE_CACHE });

export async function GET(request: Request, ctx: Context) {
  const { id } = await ctx.params;
  try {
    const provider = isProviderId(id);
    const uid = provider ? await uidFromRequest(request) : null;
    const recipe = uid ? await openRecipe(recipeStore(), spoonacularProvider(), uid, Number(id)) : await readPublicRecipe(id);
    return recipe ? Response.json({ recipe }, { headers: provider && !uid ? PUBLIC_CACHE : PRIVATE_CACHE }) : notFound();
  } catch (error) {
    console.error("Could not load recipe", error);
    return Response.json({ error: "Could not load this recipe." }, { status: 503 });
  }
}

async function changeSharing(request: Request, ctx: Context, shared: boolean) {
  const uid = await uidFromRequest(request);
  if (!uid) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isOwnId(id)) return notFound();
  try {
    const done = await getAdminDb().runTransaction(async (transaction) => {
      const [link, recipe] = await Promise.all([transaction.get(sharedRef(id)), transaction.get(ownRef(uid, id))]);
      if (link.exists && link.get("uid") !== uid) return false;
      if (shared && recipe.get("kind") !== "own") return false;
      if (shared) transaction.set(sharedRef(id), { uid, createdAt: Date.now() });
      else transaction.delete(sharedRef(id));
      if (recipe.exists) transaction.update(ownRef(uid, id), { shared });
      return true;
    });
    return done ? Response.json({ ok: true }) : notFound();
  } catch (error) {
    console.error("Could not change recipe sharing", error);
    return Response.json({ error: "Could not change sharing." }, { status: 503 });
  }
}

export function POST(request: Request, ctx: Context) {
  return changeSharing(request, ctx, true);
}

export function DELETE(request: Request, ctx: Context) {
  return changeSharing(request, ctx, false);
}
