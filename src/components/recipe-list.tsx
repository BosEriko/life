"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Alert, Button, Card, Flex, Input, Skeleton, Typography, theme } from "antd";
import { HeartFilled, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { ChefHatIcon } from "@/components/chef-hat-icon";
import { EmptyState } from "@/components/empty-state";
import { useRecipes } from "@/components/recipes-provider";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { isProviderId, matchesRecipe, recipeFacts, recipeHref, type CatalogRecipe } from "@/lib/recipes";

type View = "all" | "own" | "saved" | "history";
type Row = { key: string; title: string; image: string | null; meta: string; saved: boolean; id: string; provider: boolean };

const PAGE = 24;

export function RecipeList({ view, catalog = [], hiddenId, onAdd, extra }: { view: View; catalog?: CatalogRecipe[]; hiddenId?: number; onAdd?: () => void; extra?: ReactNode }) {
  const { token } = theme.useToken();
  const { recipes: userRecipes, ready, error, savedIds, seen } = useRecipes();
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const searching = search.trim() !== "";
  const scope: View = searching && view !== "own" ? "all" : view;
  const catalogById = new Map(catalog.map((recipe) => [recipe.recipeId, recipe]));

  const userRows = [...userRecipes]
    .sort((a, b) => (b.kind === "own" ? b.createdAt : b.savedAt).localeCompare(a.kind === "own" ? a.createdAt : a.savedAt) || a.id.localeCompare(b.id))
    .filter((recipe) => scope === "all" || recipe.kind === scope)
    .map((recipe): Row => {
      if (recipe.kind === "own") return { key: recipe.id, title: recipe.title, image: null, meta: recipeFacts(recipe.minutes, recipe.calories) || `${recipe.ingredients.length} ${recipe.ingredients.length === 1 ? "ingredient" : "ingredients"}`, saved: false, id: recipe.id, provider: false };
      const known = catalogById.get(recipe.recipeId);
      return { key: recipe.id, title: recipe.title, image: recipe.image, meta: recipeFacts(known?.minutes, known?.calories) || "Saved", saved: true, id: String(recipe.recipeId), provider: true };
    });
  const seenIds = new Set(seen.recipes.map((recipe) => recipe.id));
  const ownIds = new Set(userRecipes.flatMap((recipe) => (recipe.kind === "own" ? [recipe.id] : [])));
  const hidden = (recipeId: number) => scope === "all" && (savedIds.has(recipeId) || (!searching && recipeId === hiddenId));
  const seenRows = scope !== "all" && scope !== "history" ? [] : seen.recipes
    .filter((recipe) => !ownIds.has(recipe.id) && !hidden(Number(recipe.id)))
    .map((recipe): Row => ({ key: `seen-${recipe.id}`, title: recipe.title, image: recipe.image, meta: `Seen ${dayjs(recipe.seenAt).format("MMM D, YYYY")}`, saved: savedIds.has(Number(recipe.id)), id: recipe.id, provider: isProviderId(recipe.id) }));
  const pastRows = scope !== "all" ? [] : catalog
    .filter((recipe) => !seenIds.has(String(recipe.recipeId)) && !hidden(recipe.recipeId))
    .map((recipe): Row => ({ key: `past-${recipe.recipeId}`, title: recipe.title, image: recipe.image, meta: recipeFacts(recipe.minutes, recipe.calories) || dayjs(recipe.day).format("MMM D, YYYY"), saved: false, id: String(recipe.recipeId), provider: true }));
  const needsSeen = scope === "all" || scope === "history";
  const listReady = (scope === "history" || ready) && (!needsSeen || seen.ready);
  const recipesError = scope !== "history" && error;
  const historyError = needsSeen && seen.error;
  const rows = [...userRows, ...seenRows, ...pastRows].filter((row) => matchesRecipe(row.title, search));

  return (
    <>
      <Flex gap={12} wrap style={{ marginBottom: 16 }}>
        <Input aria-label="Search recipes" prefix={<SearchOutlined />} placeholder={view === "own" ? "Search your recipes…" : "Search saved, history and yours…"} allowClear value={search} onChange={(event) => { setSearch(event.target.value); setShown(PAGE); }} style={{ flex: "1 1 160px" }} />
        {extra}
      </Flex>

      {(recipesError || historyError) && <Alert type="error" showIcon title={recipesError ? "Could not load your recipes." : "Could not load your history."} style={{ marginBottom: 16 }} />}
      {!listReady ? <Card><Skeleton active /></Card> : rows.length === 0 ? (
        <Card>
          {searching ? <EmptyState title="No recipes found" description="Try another name." /> : view === "saved" ? <EmptyState title="Nothing saved yet" description="Save a recipe of the day to keep it here." /> : view === "history" ? <EmptyState title="No history yet" description="Each recipe of the day you see and any recipe you open is added automatically." /> : <EmptyState title="No recipes yet" description="Add one you already love to cook." action={onAdd && <Button type="primary" icon={<PlusOutlined />} onClick={onAdd}>Add recipe</Button>} />}
        </Card>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 12 }}>
            {rows.slice(0, shown).map((row) => (
              <Link key={row.key} href={recipeHref(row.id)} style={{ minWidth: 0 }}>
                <Card size="small" hoverable style={{ height: "100%" }}>
                  <Flex align="center" gap={12}>
                    <div style={{ position: "relative", width: 64, height: 64, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: token.borderRadius, overflow: "hidden", background: token.colorFillSecondary, color: token.colorTextTertiary, fontSize: 26 }}>
                      {row.image ? <Image src={row.image} alt="" fill unoptimized style={{ objectFit: "cover" }} /> : <ChefHatIcon />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Typography.Text strong style={{ display: "block", overflowWrap: "anywhere" }}>{row.title}</Typography.Text>
                      <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{row.meta}</Typography.Text>
                      {row.provider && <Typography.Text type="secondary" style={{ display: "block", fontSize: 11 }}>Powered by spoonacular</Typography.Text>}
                    </div>
                    {row.saved && <HeartFilled aria-label="Saved" style={{ color: token.colorError }} />}
                  </Flex>
                </Card>
              </Link>
            ))}
          </div>
          {rows.length > shown && <Flex justify="center" style={{ marginTop: 16 }}><Button onClick={() => setShown(shown + PAGE)}>Show more</Button></Flex>}
          {rows.some((row) => row.provider) && <Typography.Text type="secondary" style={{ display: "block", marginTop: 16, fontSize: 12 }}><SpoonacularCredit /></Typography.Text>}
        </>
      )}
    </>
  );
}
