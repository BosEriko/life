"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, App, Button, Card, Flex, Skeleton, Tag, Typography, theme } from "antd";
import { CloseOutlined, LeftOutlined, PlusOutlined, RightOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "@/components/auth-provider";
import { PageHeading } from "@/components/page-heading";
import { PlanMealModal } from "@/components/plan-meal-modal";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useMealWeek } from "@/components/use-meal-week";
import { isProviderRecipe, MEAL_SLOTS, SLOT_LABELS, weekDays, weekStart, type MealSlot, type PlannedMeal } from "@/lib/meal-plan";
import { recipeHref } from "@/lib/recipes";
import { todayKey } from "@/models/users/dailies";
import { deletePlannedMeal } from "@/models/users/meal-plans";

export function MealPlanner() {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const today = todayKey();
  const thisWeek = weekStart(today);
  const [week, setWeek] = useState(thisWeek);
  const [adding, setAdding] = useState<{ day: string; slot: MealSlot } | null>(null);
  const { meals, ready, error } = useMealWeek(week);
  const days = weekDays(week);

  function move(weeks: number) {
    setWeek(dayjs(week).add(weeks, "week").format("YYYY-MM-DD"));
  }

  function remove(meal: PlannedMeal) {
    if (!user) return;
    void deletePlannedMeal(user.uid, meal).catch(() => message.error("Could not remove the meal."));
  }

  return (
    <>
      <PageHeading title="Meal planner" subtitle="Decide what to eat this week." />

      <Flex align="center" gap={8} wrap style={{ marginBottom: 16 }}>
        <Button aria-label="Previous week" icon={<LeftOutlined />} onClick={() => move(-1)} />
        <Button aria-label="Next week" icon={<RightOutlined />} onClick={() => move(1)} />
        <Typography.Text strong>{dayjs(days[0]).format("MMM D")} – {dayjs(days[6]).format("MMM D, YYYY")}</Typography.Text>
        {week !== thisWeek && <Button type="link" onClick={() => setWeek(thisWeek)}>This week</Button>}
      </Flex>

      {error && <Alert type="error" showIcon title="Could not load your meal plan." style={{ marginBottom: 16 }} />}
      {!ready ? <Card><Skeleton active /></Card> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 12, alignItems: "start" }}>
          {days.map((day) => (
            <Card key={day} size="small" title={dayjs(day).format("dddd, MMM D")} extra={day === today && <Tag color="success" style={{ marginInlineEnd: 0 }}>Today</Tag>} style={{ minWidth: 0, boxShadow: token.boxShadowTertiary, borderColor: day === today ? token.colorPrimary : undefined }}>
              <Flex vertical gap={12}>
                {MEAL_SLOTS.map((slot) => (
                  <div key={slot}>
                    <Flex align="center" justify="space-between">
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{SLOT_LABELS[slot]}</Typography.Text>
                      <Button type="text" size="small" aria-label={`Add ${SLOT_LABELS[slot].toLowerCase()} on ${dayjs(day).format("dddd")}`} icon={<PlusOutlined />} onClick={() => setAdding({ day, slot })} />
                    </Flex>
                    {meals.filter((meal) => meal.day === day && meal.slot === slot).map((meal) => (
                      <Flex key={meal.id} align="flex-start" justify="space-between" gap={8}>
                        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{meal.recipeId ? <Link href={recipeHref(meal.recipeId)}>{meal.title}</Link> : meal.title}</span>
                        <Button type="text" size="small" aria-label={`Remove ${meal.title}`} icon={<CloseOutlined />} onClick={() => remove(meal)} style={{ color: token.colorTextTertiary }} />
                      </Flex>
                    ))}
                  </div>
                ))}
              </Flex>
            </Card>
          ))}
        </div>
      )}
      {meals.some((meal) => isProviderRecipe(meal.recipeId)) && <Typography.Text type="secondary" style={{ display: "block", marginTop: 16, fontSize: 12 }}><SpoonacularCredit /></Typography.Text>}

      {adding && <PlanMealModal day={adding.day} slot={adding.slot} onClose={() => setAdding(null)} />}
    </>
  );
}
