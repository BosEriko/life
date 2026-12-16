"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import type { PlannedMeal } from "@/lib/meal-plan";
import { watchMealWeeks } from "@/models/users/meal-plans";

export function useMealWeeks(first: string, last = first) {
  const { user } = useAuth();
  const [state, setState] = useState<{ key: string; meals: PlannedMeal[]; error: boolean } | null>(null);
  const uid = user?.uid;
  const key = `${uid}:${first}:${last}`;

  useEffect(() => {
    if (!uid) return;
    const stateKey = `${uid}:${first}:${last}`;
    return watchMealWeeks(uid, first, last, (meals) => setState({ key: stateKey, meals, error: false }), () => setState({ key: stateKey, meals: [], error: true }));
  }, [uid, first, last]);

  const current = state?.key === key ? state : null;
  return { meals: current?.meals ?? [], ready: !!current, error: current?.error ?? false };
}
