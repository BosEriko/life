export const NAV_IDS = ["health", "journal", "finance", "food"] as const;

export type NavId = (typeof NAV_IDS)[number];

export const SUBMENU_IDS = {
  health: ["dashboard", "database", "records"],
  journal: ["notes", "tasks", "todo", "board"],
  finance: ["dashboard", "accounts", "records", "budgets", "debts"],
  food: ["dashboard", "planner", "recipes"],
} as const;

export type SubmenuSection = keyof typeof SUBMENU_IDS;

export type SubmenuOrder = { [Section in SubmenuSection]: string[] };

export function readOrder<T extends string>(value: unknown, ids: readonly T[]): T[] {
  const known = new Set<string>(ids);
  const picked = Array.isArray(value) ? value.filter((id): id is T => typeof id === "string" && known.has(id)) : [];
  const order = [...new Set(picked)];
  ids.forEach((id, index) => {
    if (order.includes(id)) return;
    const previous = ids.slice(0, index).reverse().find((item) => order.includes(item));
    order.splice(previous ? order.indexOf(previous) + 1 : 0, 0, id);
  });
  return order;
}

function renamed(value: unknown, from: string, to: string) {
  return Array.isArray(value) ? value.map((id) => (id === from ? to : id)) : value;
}

export function readNavOrder(value: unknown): NavId[] {
  return readOrder(renamed(renamed(value, "records", "food"), "recipe", "food"), NAV_IDS);
}

export function readSubmenuOrder(value: unknown): SubmenuOrder {
  const data = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    health: readOrder(renamed(data.health ?? data.records, "summary", "records"), SUBMENU_IDS.health),
    journal: readOrder(data.journal, SUBMENU_IDS.journal),
    finance: readOrder(data.finance, SUBMENU_IDS.finance),
    food: readOrder(renamed(renamed(data.food, "saved", "recipes"), "history", "recipes"), SUBMENU_IDS.food),
  };
}

export function isSubmenuSection(value: string): value is SubmenuSection {
  return value in SUBMENU_IDS;
}

export function orderBy<T extends { id: string }>(items: T[], order: readonly string[]): T[] {
  return [...items].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
