import type { RecipeDetails } from "@/lib/recipes";

const SITE = "https://life.boseriko.com";

export function recipeShareLinks({ url, title, image }: { url: string; title: string; image: string | null }) {
  const link = (base: string, values: Record<string, string>) => `${base}?${Object.entries(values).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
  return {
    x: link("https://x.com/intent/tweet", { text: title, url }),
    facebook: link("https://www.facebook.com/sharer/sharer.php", { u: url }),
    whatsapp: link("https://wa.me/", { text: `${title} ${url}` }),
    telegram: link("https://t.me/share/url", { url, text: title }),
    reddit: link("https://www.reddit.com/submit", { url, title }),
    ...(image ? { pinterest: link("https://www.pinterest.com/pin/create/button/", { url, media: image, description: title }) } : {}),
    email: link("mailto:", { subject: title, body: url }),
  };
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function shorten(text: string, length: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= length ? clean : `${clean.slice(0, length - 1).replace(/\s+\S*$/, "")}…`;
}

export function previewImage(image: string | null) {
  if (!image) return { url: `${SITE}/opengraph-image`, width: 1200, height: 630 };
  const sized = /^(https:\/\/(?:img\.)?spoonacular\.com\/.+)-\d+x\d+(\.\w+)$/.exec(image);
  return sized ? { url: `${sized[1]}-636x393${sized[2]}`, width: 636, height: 393 } : { url: image, width: null, height: null };
}

export function recipePreviewHtml(id: string, recipe: RecipeDetails | null) {
  const url = `${SITE}/food/recipe/${encodeURIComponent(id)}`;
  const title = recipe ? shorten(recipe.title, 120) : "Life Tracker";
  const facts = recipe ? [
    recipe.minutes !== null && `${recipe.minutes} min`,
    recipe.servings !== null && `${recipe.servings} ${recipe.servings === 1 ? "serving" : "servings"}`,
    recipe.calories !== null && `${recipe.calories.toLocaleString("en-US")} kcal each`,
  ].filter(Boolean).join(" · ") : "";
  const about = recipe ? recipe.extra?.summary || (recipe.ingredients.length > 0 ? `Made with ${recipe.ingredients.join(", ")}` : "") : "This recipe isn't available.";
  const description = shorten([facts, about].filter(Boolean).join(". "), 200);
  const image = previewImage(recipe?.image ?? null);
  const tags = [
    ["property", "og:type", "article"],
    ["property", "og:site_name", "Life Tracker"],
    ["property", "og:locale", "en_US"],
    ["property", "og:url", url],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", image.url],
    ...(image.width ? [["property", "og:image:width", String(image.width)], ["property", "og:image:height", String(image.height)]] : []),
    ["property", "og:image:alt", title],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image.url],
    ["name", "twitter:image:alt", title],
    ["name", "description", description],
    ["name", "robots", "noindex"],
  ].map(([kind, name, content]) => `<meta ${kind}="${name}" content="${escapeHtml(content)}">`).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<link rel="canonical" href="${escapeHtml(url)}">
${tags}
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(description)}</p>
<a href="${escapeHtml(url)}">Life Tracker</a>
</body>
</html>`;
}
