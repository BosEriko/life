import test from "node:test";
import assert from "node:assert/strict";
import { previewImage, recipePreviewHtml, recipeShareLinks } from "../src/lib/recipe-share.ts";

const recipe = { title: 'Mom\'s "Best" <Adobo> & rice', image: "https://img.spoonacular.com/recipes/716429-556x370.jpg", servings: 4, minutes: 60, ingredients: ["1 kg chicken", "soy sauce"], steps: [], calories: 1500, sodium: null, sourceName: null, sourceUrl: null };

test("share links carry the recipe safely encoded", () => {
  const links = recipeShareLinks({ url: "https://life.boseriko.com/food/recipe/7", title: "Fish & chips?", image: null });
  assert.equal(links.x, "https://x.com/intent/tweet?text=Fish%20%26%20chips%3F&url=https%3A%2F%2Flife.boseriko.com%2Ffood%2Frecipe%2F7");
  assert.equal(links.facebook, "https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Flife.boseriko.com%2Ffood%2Frecipe%2F7");
  assert.equal(links.email.startsWith("mailto:?subject=Fish%20%26%20chips%3F&body=https"), true);
  assert.equal("pinterest" in links, false);
  assert.match(recipeShareLinks({ url: "u", title: "t", image: "https://a/b.jpg" }).pinterest, /media=https%3A%2F%2Fa%2Fb\.jpg/);
});

test("the preview page describes the recipe and escapes its text", () => {
  const html = recipePreviewHtml("7", recipe);
  assert.match(html, /<meta property="og:title" content="Mom&#39;s &quot;Best&quot; &lt;Adobo&gt; &amp; rice">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/life\.boseriko\.com\/food\/recipe\/7">/);
  assert.match(html, /og:image" content="https:\/\/img\.spoonacular\.com\/recipes\/716429-636x393\.jpg"/);
  assert.match(html, /60 min · 4 servings · 1,500 kcal each\. Made with 1 kg chicken, soy sauce/);
  assert.match(html, /twitter:card" content="summary_large_image"/);
  assert.equal(html.includes("<Adobo>"), false);
});

test("a missing recipe gives nothing away and odd images are kept as they are", () => {
  const html = recipePreviewHtml('"><script>', null);
  assert.match(html, /og:title" content="Life Tracker"/);
  assert.equal(html.includes("<script>"), false);
  assert.equal(previewImage("https://example.com/a-1x1.jpg").url, "https://example.com/a-1x1.jpg");
  assert.equal(previewImage(null).width, 1200);
});
