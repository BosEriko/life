"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import type { PlannedMeal } from "@/lib/meal-plan";
import { watchMealWeek } from "@/models/users/meal-plans";

export function useMealWeek(week: string) {
  const { user } = useAuth();
  const [state, setState] = useState<{ key: string; meals: PlannedMeal[]; error: boolean } | null>(null);
  const uid = user?.uid;
  const key = `${uid}:${week}`;

  useEffect(() => {
    if (!uid) return;
    const stateKey = `${uid}:${week}`;
    return watchMealWeek(uid, week, (meals) => setState({ key: stateKey, meals, error: false }), () => setState({ key: stateKey, meals: [], error: true }));
  }, [uid, week]);

  const current = state?.key === key ? state : null;
  return { meals: current?.meals ?? [], ready: !!current, error: current?.error ?? false };
}
