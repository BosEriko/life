import type { Task, TaskFinance } from "@/lib/task-schedule";

export const ACCOUNT_TYPES = ["Cash", "Bank account", "Savings", "Credit card", "Investment", "Loan", "Wise", "Debt", "Other"];
export const CURRENCIES = ["PHP", "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "CNY", "HKD", "SGD", "KRW", "INR", "AED", "NZD"];
export type FinanceAccount = { id: string; name: string; color: string; type: string; initialMinor: number; balanceMinor: number; currency: string; excludeFromStatistics: boolean; provider?: string; order?: number; deletedAt?: string; hiddenAt?: string | null; source?: "wise" | null };
export const DEBT_ACTIONS = ["borrow", "repay", "lend", "collect"] as const;
export type DebtAction = (typeof DEBT_ACTIONS)[number];
export type FinanceRecord = { id: string; type: "expense" | "income" | "transfer" | "debt"; amountMinor: number; accountId: string; destinationId: string | null; currency: string; category: string; labels: string[]; date: string; occurredAt: string; description: string; debtAction?: DebtAction | null; taskId?: string; wiseId?: string };

export function isDebtAccount(account: Pick<FinanceAccount, "type">) {
  return account.type === "Debt";
}

export function debtStatus(account: FinanceAccount) {
  if (account.balanceMinor < 0) return `You owe ${money(-account.balanceMinor, account.currency)}`;
  if (account.balanceMinor > 0) return `Owes you ${money(account.balanceMinor, account.currency)}`;
  return "Settled";
}

export function sortByLatestDebtRecord(accounts: FinanceAccount[], records: Pick<FinanceRecord, "type" | "destinationId" | "occurredAt">[]) {
  const latest = new Map<string, string>();
  for (const record of records) if (record.type === "debt" && record.destinationId && record.occurredAt > (latest.get(record.destinationId) ?? "")) latest.set(record.destinationId, record.occurredAt);
  return [...accounts].sort((a, b) => (latest.get(b.id) ?? "").localeCompare(latest.get(a.id) ?? ""));
}

export function sortAccounts(accounts: FinanceAccount[]) {
  return [...accounts].sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name));
}

export function currencyDigits(currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function toMinor(amount: number, currency: string) {
  return Math.round(amount * 10 ** currencyDigits(currency));
}

export function money(minor: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 10 ** currencyDigits(currency));
}

function apcaLuminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => (parseInt(hex.slice(start, start + 2), 16) / 255) ** 2.4);
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  return y > 0.022 ? y : y + (0.022 - y) ** 1.414;
}

function apcaContrast(text: string, background: string) {
  const t = apcaLuminance(text);
  const b = apcaLuminance(background);
  const contrast = b > t ? (b ** 0.56 - t ** 0.57) * 1.14 : (b ** 0.65 - t ** 0.62) * 1.14;
  return Math.abs(contrast) < 0.1 ? 0 : Math.abs(contrast) - 0.027;
}

export const EMERGENCY_FUND_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24];
export const DEFAULT_EMERGENCY_FUND_MONTHS = 6;

export function emergencyFundMonthsOrDefault(value: unknown) {
  return typeof value === "number" && EMERGENCY_FUND_MONTHS.includes(value) ? value : DEFAULT_EMERGENCY_FUND_MONTHS;
}

export const EMERGENCY_FUND_AVERAGE_MONTHS = [1, 2, 3, 6, 9, 12];
export const DEFAULT_EMERGENCY_FUND_AVERAGE_MONTHS = 12;

export function emergencyFundAverageMonthsOrDefault(value: unknown) {
  return typeof value === "number" && EMERGENCY_FUND_AVERAGE_MONTHS.includes(value) ? value : DEFAULT_EMERGENCY_FUND_AVERAGE_MONTHS;
}

function monthStart(today: string, monthsBack: number) {
  const [year, month] = today.split("-").map(Number);
  const index = year * 12 + month - 1 - monthsBack;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

function monthsBetween(from: string, to: string) {
  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  return (toYear - fromYear) * 12 + toMonth - fromMonth;
}

export function emergencyFundSince(today: string, period: number) {
  return monthStart(today, period);
}

function monthlySpending(ids: Set<string>, records: Pick<FinanceRecord, "type" | "accountId" | "date" | "amountMinor">[], period: number, today: string) {
  const until = monthStart(today, 0);
  const since = monthStart(today, period);
  const expenses = records.filter((record) => record.type === "expense" && ids.has(record.accountId) && record.date >= since && record.date < until);
  const spent = expenses.reduce((sum, record) => sum + record.amountMinor, 0);
  const firstMonth = expenses.reduce((min, record) => (record.date < min ? record.date : min), until);
  const monthsCovered = Math.min(period, Math.max(1, monthsBetween(firstMonth, until)));
  return { average: expenses.length ? Math.round(spent / monthsCovered) : 0, monthsCovered, hasExpenses: expenses.length > 0 };
}

export function averageMonthlySpending(accounts: FinanceAccount[], records: Pick<FinanceRecord, "type" | "accountId" | "date" | "amountMinor">[], currency: string, period: number, today: string) {
  const ids = new Set(accounts.filter((account) => !account.deletedAt && !account.excludeFromStatistics && account.currency === currency).map((account) => account.id));
  return monthlySpending(ids, records, period, today);
}

export function emergencyFund(accounts: FinanceAccount[], records: Pick<FinanceRecord, "type" | "accountId" | "date" | "amountMinor">[], goal: number, period: number, today: string, monthlyBudgetOf: ((currency: string) => number | null) | null = null) {
  const counted = accounts.filter((account) => !account.deletedAt && !account.excludeFromStatistics);
  if (counted.length === 0) return null;
  const currencyCounts = new Map<string, number>();
  for (const account of counted) currencyCounts.set(account.currency, (currencyCounts.get(account.currency) ?? 0) + 1);
  const currency = [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const inCurrency = counted.filter((account) => account.currency === currency);
  const ids = new Set(inCurrency.map((account) => account.id));
  const balance = inCurrency.reduce((sum, account) => sum + account.balanceMinor, 0);

  const until = monthStart(today, 0);
  const spending = monthlySpending(ids, records, period, today);
  const { monthsCovered } = spending;
  const budget = monthlyBudgetOf ? monthlyBudgetOf(currency) : null;
  const basis: "budget" | "average" = budget !== null ? "budget" : "average";
  const average = budget ?? spending.average;
  const historyStart = monthStart(today, monthsCovered);
  const incomes = records.filter((record) => record.type === "income" && ids.has(record.accountId) && record.date >= historyStart && record.date < until);
  const averageIncome = Math.round(incomes.reduce((sum, record) => sum + record.amountMinor, 0) / monthsCovered);
  const history = Array.from({ length: monthsCovered }, (_, index) => {
    const month = monthStart(today, monthsCovered - index).slice(0, 7);
    const total = (type: string) => records.filter((record) => record.type === type && ids.has(record.accountId) && record.date.startsWith(month)).reduce((sum, record) => sum + record.amountMinor, 0);
    return { month, expense: total("expense"), income: total("income") };
  });
  const months = average > 0 ? Math.max(0, balance / average) : null;
  const shown = months === null ? null : months >= 10 ? Math.floor(months) : Math.floor(months * 10) / 10;
  const status: "good" | "fair" | "low" | "neutral" = months === null ? "neutral" : months >= goal ? "good" : months >= goal / 2 ? "fair" : "low";
  return { currency, accountCount: inCurrency.length, balance, monthsCovered, average, averageIncome, history, months, shown, status, goal, period, basis };
}

export type EmergencyFund = NonNullable<ReturnType<typeof emergencyFund>>;

export function emergencyFundOutlook(fund: Pick<EmergencyFund, "balance" | "average" | "averageIncome" | "goal">, today: string) {
  if (fund.average <= 0) return null;
  const target = fund.average * fund.goal;
  const gap = target - fund.balance;
  const saving = fund.averageIncome - fund.average;
  const savingsRate = fund.averageIncome > 0 ? saving / fund.averageIncome : null;
  const goalMonth = gap > 0 && saving > 0 ? monthStart(today, -Math.ceil(gap / saving)).slice(0, 7) : null;
  return { target, gap, saving, savingsRate, goalMonth };
}

export const FINANCE_STATUS_COLORS = { good: "#2f6b45", fair: "#7a5212", low: "#8c442c", neutral: "#3e5a4a" };

export function accountTextColor(color: string) {
  const dark = "#172019";
  return apcaContrast("#ffffff", color) >= apcaContrast(dark, color) ? "#ffffff" : dark;
}

export function readableContrast(color: string) {
  return Math.round(Math.max(apcaContrast("#ffffff", color), apcaContrast("#172019", color)) * 100);
}

function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToHex(h: number, s: number, l: number) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    const v = x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(h + 1 / 3)}${channel(h)}${channel(h - 1 / 3)}`.toUpperCase();
}

export function surfaceColor(color: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const [h, s] = hexToHsl(color);
  let l = hexToHsl(color)[2];
  const softened = s * 0.82;
  let out = hslToHex(h, softened, l);
  while (readableContrast(out) < 70 && l > 0.05) {
    l = Math.max(0.05, l - 0.03);
    out = hslToHex(h, softened, l);
  }
  return out;
}

export function accountValidation(account: FinanceAccount) {
  if (!account.name.trim() || account.name.trim().length > 80) return "Enter an account name of up to 80 characters.";
  if ((account.provider ?? "").trim().length > 120) return "Keep the provider under 120 characters.";
  if (!/^#[0-9a-f]{6}$/i.test(account.color)) return "Enter a six-digit hexadecimal color, such as #326647.";
  if (!ACCOUNT_TYPES.includes(account.type) || !CURRENCIES.includes(account.currency)) return "Choose a valid account type and currency.";
  if (!Number.isSafeInteger(account.initialMinor) || account.balanceMinor !== account.initialMinor) return "Enter a valid initial amount.";
  if (isDebtAccount(account) && !account.excludeFromStatistics) return "Debt accounts are always excluded from statistics.";
  return null;
}

export function recordValidation(record: FinanceRecord, accounts: FinanceAccount[]) {
  const account = accounts.find((item) => item.id === record.accountId);
  if (!account || account.deletedAt || account.currency !== record.currency) return "Choose an account.";
  if (!["expense", "income", "transfer", "debt"].includes(record.type)) return "Choose a record type.";
  if (isDebtAccount(account)) return record.type === "debt" ? "Choose one of your own accounts." : "Debt accounts can only be used in debt records.";
  if (!Number.isSafeInteger(record.amountMinor) || record.amountMinor <= 0) return "Enter an amount greater than zero.";
  if (!Number.isFinite(Date.parse(record.occurredAt)) || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) return "Choose a valid date and time.";
  const date = new Date(`${record.date}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== record.date) return "Choose a valid date and time.";
  if (record.type === "transfer") {
    const destination = accounts.find((item) => item.id === record.destinationId);
    if (!destination || destination.deletedAt || destination.id === account.id || destination.currency !== account.currency) return "Transfers require two different accounts with the same currency.";
    if (isDebtAccount(destination)) return "Debt accounts can only be used in debt records.";
  } else if (record.type === "debt") {
    if (!DEBT_ACTIONS.includes(record.debtAction as DebtAction)) return "Choose borrow, repay, lend or collect.";
    const person = accounts.find((item) => item.id === record.destinationId);
    if (!person || person.deletedAt || !isDebtAccount(person)) return "Choose a debt account.";
    if (person.currency !== account.currency) return "The debt account and your account must use the same currency.";
  } else if (!record.category.trim()) return "Choose a category.";
  if (record.category.length > 80 || record.description.length > 2000 || record.labels.some((label) => !label.trim() || label.length > 60) || record.labels.length > 20) return "Keep categories under 80 characters, labels under 60 characters (up to 20), and descriptions under 2,000 characters.";
  if (balanceChanges(record).some(([id, change]) => !Number.isSafeInteger((accounts.find((item) => item.id === id)?.balanceMinor ?? NaN) + change))) return "This record would exceed the supported account balance.";
  return null;
}

export function balanceChanges(record: FinanceRecord): [string, number][] {
  if (record.type === "debt") {
    const incoming = record.debtAction === "borrow" || record.debtAction === "collect" ? record.amountMinor : -record.amountMinor;
    return [[record.accountId, incoming], [record.destinationId!, -incoming]];
  }
  if (record.type === "transfer") return [[record.accountId, -record.amountMinor], [record.destinationId!, record.amountMinor]];
  return [[record.accountId, record.type === "income" ? record.amountMinor : -record.amountMinor]];
}

export function rebuiltBalance(account: FinanceAccount, records: FinanceRecord[]) {
  return records.reduce((sum, record) => sum + balanceChanges(record).filter(([id]) => id === account.id).reduce((total, [, amount]) => total + amount, 0), account.initialMinor);
}

export function financeStatistics(records: FinanceRecord[], accounts: FinanceAccount[]) {
  const totals: Record<string, { income: number; expense: number }> = {};
  for (const record of records) {
    const account = accounts.find((item) => item.id === record.accountId);
    if (!account || account.deletedAt || account.excludeFromStatistics || record.type === "transfer" || record.type === "debt") continue;
    const total = totals[record.currency] ??= { income: 0, expense: 0 };
    total[record.type] += record.amountMinor;
  }
  return totals;
}

export function taskRecordId(taskId: string, date: string) {
  return `task-${taskId}-${date}`;
}

export function taskFinanceValidation(finance: TaskFinance, accounts: FinanceAccount[]) {
  const account = accounts.find((item) => item.id === finance.accountId);
  if (!["expense", "income"].includes(finance.type)) return "Choose expense or income.";
  if (!account || account.deletedAt || isDebtAccount(account)) return "Choose an account.";
  if (!Number.isSafeInteger(finance.amountMinor) || finance.amountMinor <= 0) return "Enter an amount greater than zero.";
  if (!finance.category.trim() || finance.category.length > 80) return "Choose a category.";
  if (finance.description.length > 2000) return "Keep the description under 2,000 characters.";
  if ((finance.labels ?? []).length > 20) return "Choose up to 20 labels.";
  return null;
}

export function taskRecord(task: Pick<Task, "id" | "title" | "time">, date: string, finance: TaskFinance, accounts: FinanceAccount[], today: string, now: Date): FinanceRecord {
  const account = accounts.find((item) => item.id === finance.accountId);
  return {
    id: taskRecordId(task.id, date),
    type: finance.type,
    amountMinor: finance.amountMinor,
    accountId: finance.accountId,
    destinationId: null,
    currency: account?.currency ?? "",
    category: finance.category.trim(),
    labels: finance.labels ?? [],
    date,
    occurredAt: (date === today ? now : new Date(`${date}T${task.time}:00`)).toISOString(),
    description: finance.description.trim() || task.title.trim(),
    debtAction: null,
    taskId: task.id,
  };
}

export type WiseActivity = { id: string; type: string; title: string; description?: string; primaryAmount: string; secondaryAmount?: string; status: string; createdOn: string };

const WISE_INCOME = new Set(["BALANCE_DEPOSIT", "BALANCE_CASHBACK", "CARD_CASHBACK", "BALANCE_INTEREST", "REWARD", "FEE_REFUND", "EXCESS_REFUND", "ACQUIRING_PAYMENT"]);
const WISE_EXPENSE = new Set(["CARD_PAYMENT", "CASH_WITHDRAWAL", "DIRECT_DEBIT_TRANSACTION", "BALANCE_HOLD_FEE", "BALANCE_ASSET_FEE", "TRANSFER"]);

export function wiseText(text: string | undefined) {
  return (text ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

export function parseWiseAmount(text: string | undefined) {
  const raw = text ?? "";
  const plain = wiseText(raw);
  const match = /([0-9][0-9,]*(?:\.[0-9]+)?)\s*([A-Z]{3})/.exec(plain);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const sign = /<positive>/i.test(raw) || /^\+/.test(plain) ? 1 : /<negative>/i.test(raw) || /^[-\u2212]/.test(plain) ? -1 : 0;
  return { value, currency: match[2], sign };
}

export function wiseRecord(activity: WiseActivity, accountIds: Record<string, string>, date: string, id: string): FinanceRecord | "remove" | null {
  if (activity.status === "CANCELLED") return "remove";
  if (activity.status !== "COMPLETED" && !(activity.status === "IN_PROGRESS" && activity.type === "CARD_PAYMENT")) return null;
  const amount = [parseWiseAmount(activity.primaryAmount), parseWiseAmount(activity.secondaryAmount)].find((item) => item && accountIds[item.currency]);
  if (!amount) return null;
  const type = amount.sign === 1 ? "income" : amount.sign === -1 ? "expense" : WISE_INCOME.has(activity.type) ? "income" : WISE_EXPENSE.has(activity.type) ? "expense" : null;
  if (!type) return null;
  const amountMinor = toMinor(amount.value, amount.currency);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return null;
  const description = (wiseText(activity.title) || wiseText(activity.description) || "Wise").slice(0, 2000);
  return { id, type, amountMinor, accountId: accountIds[amount.currency], destinationId: null, currency: amount.currency, category: "others--missing", labels: [], date, occurredAt: new Date(activity.createdOn).toISOString(), description, debtAction: null, wiseId: activity.id };
}

export function debtProgress(accounts: FinanceAccount[], records: Pick<FinanceRecord, "type" | "destinationId" | "debtAction" | "amountMinor">[]) {
  const people = accounts.filter((account) => isDebtAccount(account) && !account.deletedAt && !account.hiddenAt);
  if (people.length === 0) return null;
  const counts = new Map<string, number>();
  for (const person of people) counts.set(person.currency, (counts.get(person.currency) ?? 0) + 1);
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const inCurrency = people.filter((person) => person.currency === currency);
  const ids = new Set(inCurrency.map((person) => person.id));
  const paid = (action: DebtAction) => records.filter((record) => record.type === "debt" && record.debtAction === action && ids.has(record.destinationId ?? "")).reduce((sum, record) => sum + record.amountMinor, 0);
  const side = (settled: number, remaining: number) => ({ settled, remaining, total: settled + remaining, progress: settled + remaining > 0 ? settled / (settled + remaining) : null });
  return {
    currency,
    people: inCurrency.length,
    otherCurrencies: people.length - inCurrency.length,
    owe: side(paid("repay"), inCurrency.reduce((sum, person) => sum + Math.max(0, -person.balanceMinor), 0)),
    owed: side(paid("collect"), inCurrency.reduce((sum, person) => sum + Math.max(0, person.balanceMinor), 0)),
  };
}
