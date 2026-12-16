"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, App, Button, Card, Flex, Grid, Segmented, Skeleton, Tag, Typography, theme } from "antd";
import { CloseOutlined, LeftOutlined, PlusOutlined, RightOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "@/components/auth-provider";
import { PageHeading } from "@/components/page-heading";
import { PlanMealModal } from "@/components/plan-meal-modal";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useMealWeeks } from "@/components/use-meal-weeks";
import { isProviderRecipe, MEAL_SLOTS, monthWeeks, SLOT_LABELS, weekDays, weekStart, type MealSlot, type PlannedMeal } from "@/lib/meal-plan";
import { recipeHref } from "@/lib/recipes";
import { todayKey } from "@/models/users/dailies";
import { deletePlannedMeal } from "@/models/users/meal-plans";

type View = "month" | "week";

const CELL_MEALS = 3;

function bySlot(meals: PlannedMeal[]) {
  return MEAL_SLOTS.flatMap((slot) => meals.filter((meal) => meal.slot === slot));
}

function DayCard({ day, meals, onAdd }: { day: string; meals: PlannedMeal[]; onAdd: (slot: MealSlot) => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const today = day === todayKey();

  function remove(meal: PlannedMeal) {
    if (!user) return;
    void deletePlannedMeal(user.uid, meal).catch(() => message.error("Could not remove the meal."));
  }

  const mealTitle = (meal: PlannedMeal) => <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{meal.recipeId ? <Link href={recipeHref(meal.recipeId)}>{meal.title}</Link> : meal.title}</span>;
  const removeButton = (meal: PlannedMeal) => <Button type="text" size="small" aria-label={`Remove ${meal.title}`} icon={<CloseOutlined />} onClick={() => remove(meal)} style={{ color: token.colorTextTertiary }} />;

  return (
    <Card size="small" title={dayjs(day).format("dddd, MMM D")} extra={today && <Tag color="success" style={{ marginInlineEnd: 0 }}>Today</Tag>} style={{ minWidth: 0, boxShadow: token.boxShadowTertiary, borderColor: today ? token.colorPrimary : undefined }}>
      <Flex vertical gap={12}>
        {MEAL_SLOTS.map((slot) => {
          const [planned, ...extra] = meals.filter((meal) => meal.slot === slot);
          return (
            <div key={slot}>
              <Flex align="center" justify="space-between">
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{SLOT_LABELS[slot]}</Typography.Text>
                {planned ? removeButton(planned) : <Button type="text" size="small" aria-label={`Add ${SLOT_LABELS[slot].toLowerCase()} on ${dayjs(day).format("dddd")}`} icon={<PlusOutlined />} onClick={() => onAdd(slot)} />}
              </Flex>
              {planned && mealTitle(planned)}
              {extra.map((meal) => <Flex key={meal.id} align="flex-start" justify="space-between" gap={8}>{mealTitle(meal)}{removeButton(meal)}</Flex>)}
            </div>
          );
        })}
      </Flex>
    </Card>
  );
}

function MonthGrid({ day, weeks, mealsOn, onSelect }: { day: string; weeks: string[]; mealsOn: (day: string) => PlannedMeal[]; onSelect: (day: string) => void }) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const roomy = screens.md === true;
  const today = todayKey();
  const line = `1px solid ${token.colorBorderSecondary}`;
  return (
    <Card styles={{ body: { padding: 0 } }} style={{ minWidth: 0, overflow: "hidden", boxShadow: token.boxShadowTertiary }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
        {weekDays(weeks[0]).map((date) => <Typography.Text key={date} type="secondary" style={{ padding: "8px 0", textAlign: "center", fontSize: 12 }}>{dayjs(date).format(roomy ? "ddd" : "dd")}</Typography.Text>)}
        {weeks.flatMap(weekDays).map((date, index) => {
          const meals = mealsOn(date);
          const selected = date === day;
          const outside = !dayjs(date).isSame(day, "month");
          return (
            <button
              key={date}
              type="button"
              aria-pressed={selected}
              aria-label={`${dayjs(date).format("dddd, MMMM D")}, ${meals.length === 0 ? "nothing planned" : `${meals.length} ${meals.length === 1 ? "meal" : "meals"}`}`}
              onClick={() => onSelect(date)}
              style={{ display: "flex", flexDirection: "column", alignItems: roomy ? "stretch" : "center", gap: 4, minWidth: 0, minHeight: roomy ? 108 : 54, padding: roomy ? 6 : "6px 2px", border: 0, borderTop: line, borderInlineStart: index % 7 === 0 ? 0 : line, background: selected ? token.colorPrimaryBg : "transparent", boxShadow: selected ? `inset 0 0 0 2px ${token.colorPrimary}` : undefined, color: token.colorText, font: "inherit", textAlign: "start", cursor: "pointer" }}
            >
              <span style={{ display: "grid", placeItems: "center", alignSelf: roomy ? "flex-start" : "center", width: 24, height: 24, borderRadius: "50%", fontSize: 12, fontWeight: date === today ? 700 : 500, ...(date === today ? { background: token.colorPrimary, color: token.colorTextLightSolid } : { color: outside ? token.colorTextTertiary : token.colorText }) }}>{dayjs(date).date()}</span>
              {roomy ? (
                <>
                  {meals.slice(0, CELL_MEALS).map((meal) => <span key={meal.id} title={`${SLOT_LABELS[meal.slot]}: ${meal.title}`} style={{ padding: "1px 6px", borderRadius: token.borderRadiusSM, background: token.colorFillSecondary, fontSize: 12, lineHeight: "18px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meal.title}</span>)}
                  {meals.length > CELL_MEALS && <Typography.Text type="secondary" style={{ paddingInline: 6, fontSize: 12 }}>+{meals.length - CELL_MEALS} more</Typography.Text>}
                </>
              ) : (
                <span aria-hidden style={{ display: "flex", gap: 3, height: 6 }}>{meals.slice(0, 4).map((meal) => <span key={meal.id} style={{ width: 6, height: 6, borderRadius: "50%", background: token.colorPrimary }} />)}</span>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export function MealPlanner() {
  const screens = Grid.useBreakpoint();
  const today = todayKey();
  const [view, setView] = useState<View>("month");
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState<{ day: string; slot: MealSlot } | null>(null);
  const weeks = view === "month" ? monthWeeks(day) : [weekStart(day)];
  const { meals, ready, error } = useMealWeeks(weeks[0], weeks[weeks.length - 1]);
  const days = weekDays(weeks[0]);
  const current = view === "month" ? dayjs(day).isSame(today, "month") : weeks[0] === weekStart(today);
  const mealsOn = (date: string) => bySlot(meals.filter((meal) => meal.day === date));

  function move(amount: number) {
    setDay(dayjs(day).add(amount, view).format("YYYY-MM-DD"));
  }

  return (
    <>
      <PageHeading title="Meal planner" subtitle="Decide what to eat, day by day." />

      <Flex align="center" justify="space-between" gap={8} wrap style={{ marginBottom: 16 }}>
        <Flex align="center" gap={8} wrap>
          <Button aria-label={`Previous ${view}`} icon={<LeftOutlined />} onClick={() => move(-1)} />
          <Button aria-label={`Next ${view}`} icon={<RightOutlined />} onClick={() => move(1)} />
          <Typography.Text strong>{view === "month" ? dayjs(day).format("MMMM YYYY") : `${dayjs(days[0]).format("MMM D")} – ${dayjs(days[6]).format("MMM D, YYYY")}`}</Typography.Text>
          {!current && <Button type="link" onClick={() => setDay(today)}>Today</Button>}
        </Flex>
        <Segmented<View> aria-label="Planner view" value={view} onChange={setView} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }]} />
      </Flex>

      {error && <Alert type="error" showIcon title="Could not load your meal plan." style={{ marginBottom: 16 }} />}
      {view === "month" ? (
        <div style={{ display: "grid", gridTemplateColumns: screens.lg === true ? "minmax(0, 1fr) 300px" : "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
          <MonthGrid day={day} weeks={weeks} mealsOn={mealsOn} onSelect={setDay} />
          {ready ? <DayCard day={day} meals={mealsOn(day)} onAdd={(slot) => setAdding({ day, slot })} /> : <Card size="small"><Skeleton active /></Card>}
        </div>
      ) : !ready ? <Card><Skeleton active /></Card> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 12, alignItems: "start" }}>
          {days.map((date) => <DayCard key={date} day={date} meals={mealsOn(date)} onAdd={(slot) => setAdding({ day: date, slot })} />)}
        </div>
      )}
      {meals.some((meal) => isProviderRecipe(meal.recipeId)) && <Typography.Text type="secondary" style={{ display: "block", marginTop: 16, fontSize: 12 }}><SpoonacularCredit /></Typography.Text>}

      {adding && <PlanMealModal day={adding.day} slot={adding.slot} onClose={() => setAdding(null)} />}
    </>
  );
}
