import dayjs from "dayjs";

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;

export type MealSlot = (typeof MEAL_SLOTS)[number];

export const SLOT_LABELS: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };

export const MEAL_TITLE_LIMIT = 120;

export type PlannedMeal = { id: string; day: string; slot: MealSlot; title: string; recipeId: string | null; image: string | null; addedAt: string };

export function weekStart(day: string) {
  const date = dayjs(day);
  return date.subtract((date.day() + 6) % 7, "day").format("YYYY-MM-DD");
}

export function weekDays(start: string) {
  return Array.from({ length: 7 }, (_, index) => dayjs(start).add(index, "day").format("YYYY-MM-DD"));
}

export function monthWeeks(day: string) {
  const last = weekStart(dayjs(day).endOf("month").format("YYYY-MM-DD"));
  const weeks = [weekStart(dayjs(day).startOf("month").format("YYYY-MM-DD"))];
  while (weeks[weeks.length - 1] < last) weeks.push(dayjs(weeks[weeks.length - 1]).add(7, "day").format("YYYY-MM-DD"));
  return weeks;
}

export function readMeals(value: unknown): PlannedMeal[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, Partial<PlannedMeal> | null>)
    .flatMap(([id, meal]): PlannedMeal[] => {
      if (!meal || typeof meal.day !== "string" || typeof meal.title !== "string" || !MEAL_SLOTS.includes(meal.slot as MealSlot)) return [];
      return [{ id, day: meal.day, slot: meal.slot as MealSlot, title: meal.title, recipeId: meal.recipeId ?? null, image: meal.image ?? null, addedAt: meal.addedAt ?? "" }];
    })
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id));
}

export function isProviderRecipe(recipeId: string | null) {
  return recipeId !== null && /^[1-9]\d*$/.test(recipeId);
}
