"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, Flex, Grid, Segmented, Skeleton, Typography, theme } from "antd";
import { HeartFilled, HeartOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "@/components/auth-provider";
import { ChefHatIcon } from "@/components/chef-hat-icon";
import { EmptyState } from "@/components/empty-state";
import { PageHeading } from "@/components/page-heading";
import { RecipeList } from "@/components/recipe-list";
import { RecipeModal } from "@/components/recipe-modal";
import { useRecipes } from "@/components/recipes-provider";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useMealWeek } from "@/components/use-meal-week";
import { useOnline } from "@/components/use-online";
import { MEAL_SLOTS, SLOT_LABELS, weekStart } from "@/lib/meal-plan";
import { recipeFacts, recipeHref } from "@/lib/recipes";
import { fetchRecipeFeed, type RecipeFeed } from "@/models/recipe-feed";
import { todayKey } from "@/models/users/dailies";
import { saveSeenRecipe } from "@/models/users/recipes";

export function FoodDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const online = useOnline();
  const { savedIds, seen, toggleSave } = useRecipes();
  const today = todayKey();
  const { meals, ready: planReady, error: planError } = useMealWeek(weekStart(today));
  const todayMeals = MEAL_SLOTS.flatMap((slot) => meals.filter((meal) => meal.day === today && meal.slot === slot));
  const [attempt, setAttempt] = useState(0);
  const [feedState, setFeedState] = useState<{ uid: string; attempt: number; feed: RecipeFeed | null } | null>(null);
  const [filter, setFilter] = useState<"all" | "own">("all");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchRecipeFeed(user)
      .then((feed) => { if (active) setFeedState({ uid: user.uid, attempt, feed }); })
      .catch(() => { if (active) setFeedState({ uid: user.uid, attempt, feed: null }); });
    return () => { active = false; };
  }, [user, attempt]);

  const feedResult = feedState?.uid === user?.uid && feedState?.attempt === attempt ? feedState : null;
  const feed = feedResult?.feed ?? null;
  const daily = feed?.daily ?? null;
  const catalog = feed?.catalog ?? [];
  const unseenDaily = user && daily && seen.ready && !seen.error && !seen.recipes.some((recipe) => recipe.recipeId === daily.recipeId) ? daily : null;

  useEffect(() => {
    if (!user || !unseenDaily) return;
    void saveSeenRecipe(user.uid, unseenDaily).catch(() => {});
  }, [user, unseenDaily]);

  const dailySaved = !!daily && savedIds.has(daily.recipeId);

  return (
    <>
      <PageHeading title="Food" subtitle="Today's meals, a new recipe every day, and your own." extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>Add recipe</Button>} />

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
                <Button type="primary" href={recipeHref(String(daily.recipeId))} onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); router.push(recipeHref(String(daily.recipeId))); }}>View recipe</Button>
                <Button icon={dailySaved ? <HeartFilled style={{ color: token.colorError }} /> : <HeartOutlined />} aria-pressed={dailySaved} onClick={() => toggleSave(daily)}>{dailySaved ? "Saved" : "Save"}</Button>
              </Flex>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}><SpoonacularCredit /></Typography.Text>
            </Flex>
          </div>
        )}
      </Card>

      <Card size="small" title="Today's meals" extra={<Link href="/food/planner">Meal planner</Link>} style={{ marginBottom: 24, boxShadow: token.boxShadowTertiary }}>
        {planError ? <Typography.Text type="danger">Could not load your meal plan.</Typography.Text> : !planReady ? <Skeleton active title={false} paragraph={{ rows: 2 }} /> : todayMeals.length === 0 ? <Typography.Text type="secondary">Nothing planned for today.</Typography.Text> : (
          <Flex vertical gap={8}>
            {todayMeals.map((meal) => (
              <Flex key={meal.id} gap={12}>
                <Typography.Text type="secondary" style={{ width: 72, flexShrink: 0 }}>{SLOT_LABELS[meal.slot]}</Typography.Text>
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{meal.recipeId ? <Link href={recipeHref(meal.recipeId)}>{meal.title}</Link> : meal.title}</span>
              </Flex>
            ))}
          </Flex>
        )}
      </Card>

      <RecipeList view={filter} catalog={catalog} hiddenId={daily?.recipeId} onAdd={() => setAdding(true)} extra={<Segmented aria-label="Which recipes" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "own", label: "Mine" }]} />} />

      {adding && <RecipeModal onClose={() => setAdding(false)} />}
    </>
  );
}
