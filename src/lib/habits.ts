export type HabitTone = "good" | "bad";
export type HabitDefinition = { id: string; name: string; icon: string; tone: HabitTone; order: number; hidden: boolean; tracked: boolean };

export const HABIT_LIMITS = { name: 40, perTone: 20 };

const DEFAULTS: HabitDefinition[] = [
  { id: "bath", name: "Bath", icon: "bath", tone: "good", order: 0, hidden: false, tracked: false },
  { id: "brushTeeth", name: "Brush", icon: "tooth", tone: "good", order: 1, hidden: false, tracked: false },
  { id: "steps", name: "10k steps", icon: "shoe-prints", tone: "good", order: 2, hidden: false, tracked: false },
  { id: "junkFood", name: "Junk food", icon: "burger", tone: "bad", order: 0, hidden: false, tracked: true },
  { id: "junkDrink", name: "Junk drink", icon: "bottle-water", tone: "bad", order: 1, hidden: false, tracked: true },
  { id: "ateOutsideWindow", name: "Off-window eating", icon: "clock", tone: "bad", order: 2, hidden: false, tracked: true },
];

const DEFAULT_IDS = new Set(DEFAULTS.map((habit) => habit.id));

export const FIELD_HABIT_IDS = ["bath", "brushTeeth", "steps"] as const;

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function readHabits(value: unknown): HabitDefinition[] {
  const stored = object(value);
  const defaults = DEFAULTS.flatMap((habit) => {
    const saved = object(stored[habit.id]);
    if (habit.tracked) return [{ ...habit, hidden: saved.hidden === true }];
    if (saved.deleted === true) return [];
    return [{
      ...habit,
      name: typeof saved.name === "string" && saved.name ? saved.name : habit.name,
      icon: typeof saved.icon === "string" && saved.icon ? saved.icon : habit.icon,
      hidden: saved.hidden === true,
    }];
  });
  const custom = Object.entries(stored).flatMap(([id, raw]): HabitDefinition[] => {
    const saved = object(raw);
    if (DEFAULT_IDS.has(id) || saved.deleted === true || typeof saved.name !== "string" || !saved.name || (saved.tone !== "good" && saved.tone !== "bad")) return [];
    return [{ id, name: saved.name, icon: typeof saved.icon === "string" ? saved.icon : "star", tone: saved.tone, order: typeof saved.order === "number" ? saved.order : 0, hidden: saved.hidden === true, tracked: false }];
  });
  return [...defaults, ...custom].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function habitValidation(habit: Pick<HabitDefinition, "id" | "name" | "tone">, habits: HabitDefinition[]) {
  const name = habit.name.trim();
  if (!name) return "Enter a name.";
  if (name.length > HABIT_LIMITS.name) return `Keep the name under ${HABIT_LIMITS.name} characters.`;
  const others = habits.filter((item) => item.id !== habit.id);
  if (others.some((item) => item.name.toLowerCase() === name.toLowerCase())) return "You already have a habit with this name.";
  if (others.filter((item) => item.tone === habit.tone && !item.tracked).length >= HABIT_LIMITS.perTone) return `You can have up to ${HABIT_LIMITS.perTone} of these.`;
  return null;
}

export function readHabitChecks(value: unknown): Record<string, boolean> {
  const data = object(value);
  const checks = Object.entries({ ...Object.fromEntries(FIELD_HABIT_IDS.map((id) => [id, data[id]])), ...object(data.done) });
  return Object.fromEntries(checks.filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
}

export function habitCheckPayload(id: string, checked: boolean) {
  return (FIELD_HABIT_IDS as readonly string[]).includes(id) ? { [id]: checked } : { done: { [id]: checked } };
}
