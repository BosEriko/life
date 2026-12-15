"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Alert, App, Button, Card, Flex, Grid, Input, Segmented, Skeleton, Typography, theme } from "antd";
import { HeartFilled, HeartOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "@/components/auth-provider";
import { ChefHatIcon } from "@/components/chef-hat-icon";
import { EmptyState } from "@/components/empty-state";
import { IntakeModal } from "@/components/intake-modal";
import { PageHeading } from "@/components/page-heading";
import { OwnRecipeDetails, ProviderRecipeDetails, type ProviderSelection } from "@/components/recipe-details";
import { RecipeModal } from "@/components/recipe-modal";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useOnline } from "@/components/use-online";
import { matchesRecipe, type OwnRecipe, type UserRecipe } from "@/lib/recipes";
import { fetchRecipeFeed, type RecipeFeed } from "@/models/recipe-feed";
import { deleteRecipe, saveProviderRecipe, watchRecipes } from "@/models/users/recipes";

type Filter = "all" | "own" | "saved";
type Open = { kind: "own"; id: string } | { kind: "provider"; selection: ProviderSelection };
type Row = { key: string; title: string; image: string | null; meta: string; saved: boolean; open: Open };

const PAGE = 24;

function recipeFacts(minutes: number | null | undefined, calories: number | null | undefined) {
  return [minutes != null && `${minutes} min`, calories != null && `${calories.toLocaleString()} kcal`].filter(Boolean).join(" · ");
}

export function RecipeWorkspace() {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const online = useOnline();
  const [recipesState, setRecipesState] = useState<{ uid: string; rows: UserRecipe[]; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [feedState, setFeedState] = useState<{ uid: string; attempt: number; feed: RecipeFeed | null } | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Open | null>(null);
  const [editing, setEditing] = useState<OwnRecipe | "new" | null>(null);
  const [logging, setLogging] = useState<{ name: string; calories: number | null; sodium: number | null } | null>(null);

  useEffect(() => {
    if (!user) return;
    return watchRecipes(user.uid, (rows) => setRecipesState({ uid: user.uid, rows, error: false }), () => setRecipesState({ uid: user.uid, rows: [], error: true }));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchRecipeFeed(user)
      .then((feed) => { if (active) setFeedState({ uid: user.uid, attempt, feed }); })
      .catch(() => { if (active) setFeedState({ uid: user.uid, attempt, feed: null }); });
    return () => { active = false; };
  }, [user, attempt]);

  const mine = recipesState?.uid === user?.uid ? recipesState : null;
  const feedResult = feedState?.uid === user?.uid && feedState?.attempt === attempt ? feedState : null;
  const feed = feedResult?.feed ?? null;
  const daily = feed?.daily ?? null;
  const userRecipes = mine?.rows ?? [];
  const catalog = feed?.catalog ?? [];
  const savedIds = new Set(userRecipes.flatMap((recipe) => (recipe.kind === "saved" ? [recipe.recipeId] : [])));
  const catalogById = new Map(catalog.map((recipe) => [recipe.recipeId, recipe]));

  const userRows = [...userRecipes]
    .sort((a, b) => (b.kind === "own" ? b.createdAt : b.savedAt).localeCompare(a.kind === "own" ? a.createdAt : a.savedAt) || a.id.localeCompare(b.id))
    .filter((recipe) => filter === "all" || recipe.kind === filter)
    .map((recipe): Row => {
      if (recipe.kind === "own") return { key: recipe.id, title: recipe.title, image: null, meta: recipeFacts(recipe.minutes, recipe.calories) || `${recipe.ingredients.length} ${recipe.ingredients.length === 1 ? "ingredient" : "ingredients"}`, saved: false, open: { kind: "own", id: recipe.id } };
      const known = catalogById.get(recipe.recipeId);
      return { key: recipe.id, title: recipe.title, image: recipe.image, meta: recipeFacts(known?.minutes, known?.calories) || "Saved", saved: true, open: { kind: "provider", selection: recipe } };
    });
  const pastRows = filter !== "all" ? [] : catalog
    .filter((recipe) => !savedIds.has(recipe.recipeId) && (search.trim() !== "" || recipe.recipeId !== daily?.recipeId))
    .map((recipe): Row => ({ key: `past-${recipe.recipeId}`, title: recipe.title, image: recipe.image, meta: recipeFacts(recipe.minutes, recipe.calories) || dayjs(recipe.day).format("MMM D, YYYY"), saved: false, open: { kind: "provider", selection: recipe } }));
  const rows = [...userRows, ...pastRows].filter((row) => matchesRecipe(row.title, search));

  function toggleSave(recipe: ProviderSelection) {
    if (!user) return;
    if (savedIds.has(recipe.recipeId)) {
      void deleteRecipe(user.uid, `spoonacular-${recipe.recipeId}`).catch(() => message.error("Could not remove the recipe."));
    } else {
      void saveProviderRecipe(user.uid, recipe).catch(() => message.error("Could not save the recipe."));
    }
  }

  function removeOwn(id: string) {
    if (!user) return;
    void deleteRecipe(user.uid, id).catch(() => message.error("Could not delete the recipe."));
    message.success(navigator.onLine ? "Recipe deleted." : "Deleted offline. It will sync when you reconnect.");
    setOpen(null);
  }

  function log(entry: { name: string; calories: number | null; sodium: number | null }) {
    setOpen(null);
    setLogging(entry);
  }

  const openOwn = open?.kind === "own" ? userRecipes.find((recipe): recipe is OwnRecipe => recipe.kind === "own" && recipe.id === open.id) : undefined;
  const dailySaved = !!daily && savedIds.has(daily.recipeId);

  return (
    <>
      <PageHeading title="Recipe" subtitle="A new recipe every day, plus your own." extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>Add recipe</Button>} />

      <Card styles={{ body: { padding: 0 } }} style={{ marginBottom: 24, overflow: "hidden", boxShadow: token.boxShadowTertiary }}>
        {!feedResult ? <div style={{ padding: 20 }}><Skeleton active paragraph={{ rows: 3 }} /></div> : !daily ? (
          <div style={{ padding: 20 }}>
            <EmptyState
              title={feed ? "No recipe of the day yet" : online ? "Could not load the recipe of the day" : "You're offline"}
              description={feed ? "Check back later. You can still add your own." : online ? "Your own recipes are still here." : "Connect to see the recipe of the day. Your own recipes still work."}
              action={feed ? undefined : <Button onClick={() => setAttempt(attempt + 1)}>Retry</Button>}
            />
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: screens.md === true ? "minmax(0, 2fr) minmax(0, 3fr)" : "minmax(0, 1fr)" }}>
            <div style={{ position: "relative", minHeight: 220, display: "grid", placeItems: "center", background: token.colorFillSecondary, fontSize: 48, color: token.colorTextTertiary }}>
              {daily.image ? <Image src={daily.image} alt="" fill unoptimized loading="eager" style={{ objectFit: "cover" }} /> : <ChefHatIcon />}
            </div>
            <Flex vertical justify="center" gap={12} style={{ padding: 24, minWidth: 0 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 600 }}>{daily.day === feed?.day ? "Recipe of the day" : `Recipe from ${dayjs(daily.day).format("MMMM D")}`}</Typography.Text>
              <Typography.Title level={3} style={{ margin: 0, overflowWrap: "anywhere" }}>{daily.title}</Typography.Title>
              {recipeFacts(daily.minutes, daily.calories) && <Typography.Text type="secondary">{recipeFacts(daily.minutes, daily.calories)}</Typography.Text>}
              <Flex gap={8} wrap>
                <Button type="primary" onClick={() => setOpen({ kind: "provider", selection: daily })}>View recipe</Button>
                <Button icon={dailySaved ? <HeartFilled style={{ color: token.colorError }} /> : <HeartOutlined />} aria-pressed={dailySaved} onClick={() => toggleSave(daily)}>{dailySaved ? "Saved" : "Save"}</Button>
              </Flex>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}><SpoonacularCredit /></Typography.Text>
            </Flex>
          </div>
        )}
      </Card>

      <Flex gap={12} wrap style={{ marginBottom: 16 }}>
        <Input aria-label="Search recipes" prefix={<SearchOutlined />} placeholder="Search recipes…" allowClear value={search} onChange={(event) => { setSearch(event.target.value); setShown(PAGE); }} style={{ flex: "1 1 220px" }} />
        <Segmented aria-label="Which recipes" value={filter} onChange={(value) => { setFilter(value as Filter); setShown(PAGE); }} options={[{ value: "all", label: "All" }, { value: "own", label: "Mine" }, { value: "saved", label: "Saved" }]} />
      </Flex>

      {mine?.error && <Alert type="error" showIcon title="Could not load your recipes." style={{ marginBottom: 16 }} />}
      {!mine ? <Card><Skeleton active /></Card> : rows.length === 0 ? (
        <Card>
          {search.trim() ? <EmptyState title="No recipes found" description="Try another name." /> : filter === "saved" ? <EmptyState title="Nothing saved yet" description="Save a recipe of the day to keep it here." /> : <EmptyState title="No recipes yet" description="Add one you already love to cook." action={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>Add recipe</Button>} />}
        </Card>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 12 }}>
            {rows.slice(0, shown).map((row) => (
              <Card key={row.key} size="small" hoverable role="button" tabIndex={0} aria-label={`Open ${row.title}`} onClick={() => setOpen(row.open)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(row.open); } }} style={{ minWidth: 0 }}>
                <Flex align="center" gap={12}>
                  <div style={{ position: "relative", width: 64, height: 64, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: token.borderRadius, overflow: "hidden", background: token.colorFillSecondary, color: token.colorTextTertiary, fontSize: 26 }}>
                    {row.image ? <Image src={row.image} alt="" fill unoptimized style={{ objectFit: "cover" }} /> : <ChefHatIcon />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text strong style={{ display: "block", overflowWrap: "anywhere" }}>{row.title}</Typography.Text>
                    <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{row.meta}</Typography.Text>
                    {row.open.kind === "provider" && <Typography.Text type="secondary" style={{ display: "block", fontSize: 11 }}>Powered by spoonacular</Typography.Text>}
                  </div>
                  {row.saved && <HeartFilled aria-label="Saved" style={{ color: token.colorError }} />}
                </Flex>
              </Card>
            ))}
          </div>
          {rows.length > shown && <Flex justify="center" style={{ marginTop: 16 }}><Button onClick={() => setShown(shown + PAGE)}>Show more</Button></Flex>}
        </>
      )}

      {openOwn && <OwnRecipeDetails key={openOwn.id} recipe={openOwn} onClose={() => setOpen(null)} onEdit={() => { setOpen(null); setEditing(openOwn); }} onDelete={() => removeOwn(openOwn.id)} onLog={log} />}
      {open?.kind === "provider" && <ProviderRecipeDetails key={open.selection.recipeId} selection={open.selection} saved={savedIds.has(open.selection.recipeId)} onClose={() => setOpen(null)} onToggleSave={() => toggleSave(open.selection)} onLog={log} />}
      {editing && <RecipeModal initial={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {logging && <IntakeModal open initial={{ ...logging, category: "Meal", amount: "1 serving" }} onClose={() => setLogging(null)} />}
    </>
  );
}
