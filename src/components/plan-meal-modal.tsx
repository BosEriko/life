"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { App, Button, Flex, Input, Typography, theme } from "antd";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { ChefHatIcon } from "@/components/chef-hat-icon";
import { useRecipes } from "@/components/recipes-provider";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { MEAL_TITLE_LIMIT, SLOT_LABELS, type MealSlot } from "@/lib/meal-plan";
import { matchesRecipe, type CatalogRecipe } from "@/lib/recipes";
import { fetchRecipeFeed } from "@/models/recipe-feed";
import { savePlannedMeal } from "@/models/users/meal-plans";

type Choice = { title: string; recipeId: string | null; image: string | null };

const SHOWN = 30;

export function PlanMealModal({ day, slot, onClose }: { day: string; slot: MealSlot; onClose: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const { recipes, seen } = useRecipes();
  const [search, setSearch] = useState("");
  const [catalog, setCatalog] = useState<CatalogRecipe[]>([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchRecipeFeed(user)
      .then((feed) => { if (active) setCatalog(feed?.catalog ?? []); })
      .catch(() => {});
    return () => { active = false; };
  }, [user]);

  const known = new Set(recipes.map((recipe) => (recipe.kind === "saved" ? String(recipe.recipeId) : recipe.id)));
  const mine = [...recipes]
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((recipe): Choice => (recipe.kind === "own" ? { title: recipe.title, recipeId: recipe.id, image: null } : { title: recipe.title, recipeId: String(recipe.recipeId), image: recipe.image }));
  const past = [...new Map([...catalog.map((recipe) => ({ ...recipe, id: String(recipe.recipeId) })), ...seen.recipes].map((recipe) => [recipe.id, recipe])).values()]
    .filter((recipe) => !known.has(recipe.id))
    .map((recipe): Choice => ({ title: recipe.title, recipeId: recipe.id, image: recipe.image }));
  const choices = [...mine, ...past].filter((choice) => matchesRecipe(choice.title, search)).slice(0, SHOWN);
  const typed = search.trim();

  function plan(choice: Choice) {
    if (!user) return;
    void savePlannedMeal(user.uid, { id: crypto.randomUUID(), day, slot, ...choice, addedAt: new Date().toISOString() }).catch(() => message.error("Could not plan the meal."));
    onClose();
  }

  return (
    <AppModal open title={`${SLOT_LABELS[slot]}, ${dayjs(day).format("dddd, MMM D")}`} onCancel={onClose} footer={null}>
      <Flex vertical gap={12}>
        <Input aria-label="Search recipes or type a meal" autoFocus allowClear prefix={<SearchOutlined />} placeholder="Search recipes or type a meal…" maxLength={MEAL_TITLE_LIMIT} value={search} onChange={(event) => setSearch(event.target.value)} />
        {typed && <Button block icon={<PlusOutlined />} onClick={() => plan({ title: typed, recipeId: null, image: null })} style={{ height: "auto", whiteSpace: "normal", overflowWrap: "anywhere" }}>Add “{typed}”</Button>}
        {choices.map((choice) => (
          <Button key={choice.recipeId} type="text" block onClick={() => plan(choice)} style={{ height: "auto", padding: 8, justifyContent: "flex-start", textAlign: "start", whiteSpace: "normal" }}>
            <span style={{ position: "relative", width: 44, height: 44, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: token.borderRadius, overflow: "hidden", background: token.colorFillSecondary, color: token.colorTextTertiary, fontSize: 20 }}>
              {choice.image ? <Image src={choice.image} alt="" fill unoptimized style={{ objectFit: "cover" }} /> : <ChefHatIcon />}
            </span>
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{choice.title}</span>
          </Button>
        ))}
        {choices.length === 0 && !typed && <Typography.Text type="secondary">No recipes yet. Type a meal to add it.</Typography.Text>}
        {choices.some((choice) => choice.image) && <Typography.Text type="secondary" style={{ fontSize: 12 }}><SpoonacularCredit /></Typography.Text>}
      </Flex>
    </AppModal>
  );
}
