import type { FinanceAccount, FinanceRecord } from "@/lib/finance";

export const BUDGET_PERIODS = ["daily", "weekly", "monthly", "yearly"] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];
export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };

export type FinanceBudget = { id: string; name: string; color: string; icon: string; amountMinor: number; period: BudgetPeriod; categoryIds: string[]; accountIds: string[]; labels: string[]; fixed: boolean; freezable?: boolean; deadlineDay?: number | null; order: number };

export type BudgetScope = { categoryIdsOf: (category: string) => string[]; defaultAccountIds: Set<string> };

const DAY = 86_400_000;
const parse = (key: string) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
const format = (time: number) => new Date(time).toISOString().slice(0, 10);

export function daysInclusive(start: string, end: string) {
  return Math.round((parse(end) - parse(start)) / DAY) + 1;
}

export function budgetPeriodBounds(period: BudgetPeriod, today: string, offset = 0) {
  const time = parse(today);
  const date = new Date(time);
  if (period === "daily") {
    const day = format(time + offset * DAY);
    return { start: day, end: day };
  }
  if (period === "weekly") {
    const start = time - ((date.getUTCDay() + 6) % 7) * DAY + offset * 7 * DAY;
    return { start: format(start), end: format(start + 6 * DAY) };
  }
  if (period === "monthly") {
    const index = date.getUTCFullYear() * 12 + date.getUTCMonth() + offset;
    const year = Math.floor(index / 12);
    const month = index % 12;
    return { start: format(Date.UTC(year, month, 1)), end: format(Date.UTC(year, month + 1, 0)) };
  }
  const year = date.getUTCFullYear() + offset;
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export function monthlyBudgetTotal(budgets: Pick<FinanceBudget, "period" | "amountMinor" | "freezable">[], jobLossMode: boolean) {
  const monthly = budgets.filter((budget) => budget.period === "monthly");
  return monthly.length ? monthly.reduce((sum, budget) => sum + effectiveBudget(budget, jobLossMode).amountMinor, 0) : null;
}

export function isFrozen(budget: Pick<FinanceBudget, "freezable">, jobLossMode: boolean) {
  return jobLossMode && budget.freezable === true;
}

export function effectiveBudget<T extends Pick<FinanceBudget, "freezable" | "amountMinor">>(budget: T, jobLossMode: boolean): T {
  return isFrozen(budget, jobLossMode) ? { ...budget, amountMinor: 0 } : budget;
}

export function budgetMatches(budget: FinanceBudget, record: Pick<FinanceRecord, "type" | "accountId" | "category" | "labels">, scope: BudgetScope) {
  if (record.type !== "expense") return false;
  if (budget.accountIds.length ? !budget.accountIds.includes(record.accountId) : !scope.defaultAccountIds.has(record.accountId)) return false;
  if (budget.categoryIds.length && !scope.categoryIdsOf(record.category).some((id) => budget.categoryIds.includes(id))) return false;
  if (budget.labels.length && !record.labels.some((label) => budget.labels.includes(label))) return false;
  return true;
}

type MatchRecord = Pick<FinanceRecord, "type" | "accountId" | "category" | "labels">;

export function budgetOwner(budgets: FinanceBudget[], record: MatchRecord, scope: BudgetScope) {
  const categoryIds = scope.categoryIdsOf(record.category);
  const categoryRank = (budget: FinanceBudget) => budget.categoryIds.length ? categoryIds.findIndex((id) => budget.categoryIds.includes(id)) : categoryIds.length;
  const first = (value: boolean) => (value ? 0 : 1);
  return budgets.filter((budget) => budgetMatches(budget, record, scope)).sort((a, b) =>
    first(a.labels.length > 0) - first(b.labels.length > 0)
    || categoryRank(a) - categoryRank(b)
    || first(a.accountIds.length > 0) - first(b.accountIds.length > 0)
    || a.order - b.order
    || a.name.localeCompare(b.name)
    || a.id.localeCompare(b.id))[0] ?? null;
}

function splitRecords<T extends MatchRecord & Pick<FinanceRecord, "date">>(budget: FinanceBudget, budgets: FinanceBudget[], records: T[], start: string, end: string, scope: BudgetScope) {
  const rivals = budgets.filter((item) => item.period === budget.period);
  return records
    .filter((record) => record.date >= start && record.date <= end && budgetMatches(budget, record, scope))
    .map((record) => ({ record, owner: budgetOwner(rivals, record, scope) ?? budget }));
}

export function budgetRecords<T extends MatchRecord & Pick<FinanceRecord, "date">>(budget: FinanceBudget, budgets: FinanceBudget[], records: T[], start: string, end: string, scope: BudgetScope) {
  return splitRecords(budget, budgets, records, start, end, scope).filter(({ owner }) => owner.id === budget.id).map(({ record }) => record);
}

export function budgetOverlaps<T extends MatchRecord & Pick<FinanceRecord, "date" | "amountMinor">>(budget: FinanceBudget, budgets: FinanceBudget[], records: T[], start: string, end: string, scope: BudgetScope) {
  const overlaps = new Map<string, { budget: FinanceBudget; count: number; amountMinor: number }>();
  for (const { record, owner } of splitRecords(budget, budgets, records, start, end, scope)) {
    if (owner.id === budget.id) continue;
    const current = overlaps.get(owner.id) ?? { budget: owner, count: 0, amountMinor: 0 };
    overlaps.set(owner.id, { budget: owner, count: current.count + 1, amountMinor: current.amountMinor + record.amountMinor });
  }
  return [...overlaps.values()].sort((a, b) => b.amountMinor - a.amountMinor);
}

export type BudgetStatus = "on-track" | "at-risk" | "over" | "under";

export function budgetProgress(budget: Pick<FinanceBudget, "amountMinor" | "period" | "fixed">, spentMinor: number, start: string, end: string, today: string, unitMinor: number) {
  const total = daysInclusive(start, end);
  const current = today >= start && today <= end;
  const past = today > end;
  const elapsed = current ? daysInclusive(start, today) : past ? total : 0;
  const daysLeft = current ? daysInclusive(today, end) : 0;
  const leftMinor = budget.amountMinor - spentMinor;
  const dailyAllowanceMinor = daysLeft > 0 && leftMinor > 0 ? Math.floor(leftMinor / daysLeft / unitMinor) * unitMinor : 0;
  const expectedMinor = Math.round((budget.amountMinor * elapsed) / total);
  const projectedMinor = elapsed > 0 ? Math.round((spentMinor * total) / elapsed) : spentMinor;
  const paced = current && budget.period !== "daily" && !budget.fixed;
  const status: BudgetStatus = spentMinor > budget.amountMinor ? "over" : past ? "under" : paced && projectedMinor > budget.amountMinor ? "at-risk" : "on-track";
  return {
    total,
    elapsed,
    daysLeft,
    current,
    past,
    leftMinor,
    dailyAllowanceMinor,
    expectedMinor,
    projectedMinor,
    paced,
    early: paced && elapsed / total < 0.15,
    status,
    recoveryDays: status === "at-risk" ? Math.max(1, Math.ceil((spentMinor * total) / budget.amountMinor - elapsed)) : 0,
    ratio: budget.amountMinor > 0 ? spentMinor / budget.amountMinor : spentMinor > 0 ? 1 : 0,
  };
}

export function budgetDeadline(day: number, date: string) {
  const { start, end } = budgetPeriodBounds("monthly", date);
  return `${start.slice(0, 8)}${String(Math.min(day, daysInclusive(start, end))).padStart(2, "0")}`;
}

export function budgetDaysLeft(budget: Pick<FinanceBudget, "period" | "deadlineDay">, progress: { current: boolean; daysLeft: number }, date: string, today: string) {
  const leftText = (days: number) => `${days} ${days === 1 ? "day" : "days"} left`;
  if (budget.period !== "monthly" || budget.deadlineDay == null) return { text: leftText(progress.daysLeft), due: null };
  const deadline = budgetDeadline(budget.deadlineDay, date);
  const day = Number(deadline.slice(8, 10));
  const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  return { text: leftText(progress.current ? Math.max(0, daysInclusive(today, deadline)) : 0), due: `${day}${suffix}` };
}

export function budgetValidation(budget: FinanceBudget, accounts: FinanceAccount[]) {
  const name = budget.name.trim();
  if (!name || name.length > 60) return "Enter a budget name of up to 60 characters.";
  if (!/^#[0-9a-f]{6}$/i.test(budget.color)) return "Choose a six-digit hexadecimal color.";
  if (!budget.icon || budget.icon.length > 60) return "Choose an icon.";
  if (!Number.isSafeInteger(budget.amountMinor) || budget.amountMinor <= 0) return "Enter an amount greater than zero.";
  if (!BUDGET_PERIODS.includes(budget.period)) return "Choose a period.";
  if (budget.categoryIds.length > 100 || budget.accountIds.length > 50 || budget.labels.length > 50) return "Pick fewer categories, accounts or labels.";
  for (const id of budget.accountIds) {
    const account = accounts.find((item) => item.id === id);
    if (!account || account.deletedAt || account.type === "Debt") return "Choose your own accounts.";
  }
  if (budget.deadlineDay != null && (!Number.isInteger(budget.deadlineDay) || budget.deadlineDay < 1 || budget.deadlineDay > 31)) return "Choose a deadline day from 1 to 31.";
  if (!Number.isFinite(budget.order)) return "Enter a valid order.";
  return null;
}
