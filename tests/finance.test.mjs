import test from "node:test";
import assert from "node:assert/strict";
import { accountValidation, balanceChanges, debtStatus, financeCurrencyOrDefault, matchingWiseLinks, money, taskFinanceValidation, taskRecord, taskRecordId, DEFAULT_EMERGENCY_FUND_AVERAGE_MONTHS, DEFAULT_EMERGENCY_FUND_MONTHS, emergencyFund, emergencyFundOutlook, sortByLatestDebtRecord, parseWiseAmount, wiseRecord, debtProgress, emergencyFundSince, emergencyFundAverageMonthsOrDefault, emergencyFundMonthsOrDefault, financeStatistics, rebuiltBalance, recordValidation, toMinor } from "../src/lib/finance.ts";

const cash = { id: "cash", name: "Cash", color: "#326647", type: "Cash", initialMinor: 100000, balanceMinor: 100000, excludeFromStatistics: false };
const bank = { ...cash, id: "bank", type: "Bank account", initialMinor: 200000, balanceMinor: 200000 };
const accounts = [cash, bank];
const expense = { id: "expense", type: "expense", amountMinor: 1234, accountId: "cash", destinationId: null, category: "Food & drink", labels: ["Lunch"], date: "2026-10-02", occurredAt: "2026-10-02T12:00:00Z", description: "Lunch" };
const income = { ...expense, id: "income", type: "income", amountMinor: 50000 };
const transfer = { ...expense, id: "transfer", type: "transfer", amountMinor: 20000, destinationId: "bank", category: "Transfer" };

test("account validation accepts negative initial balances and rejects invalid fields", () => {
  assert.equal(accountValidation(cash), null);
  assert.equal(accountValidation({ ...cash, initialMinor: -5000, balanceMinor: -5000 }), null);
  for (const patch of [{ name: " " }, { color: "green" }, { color: "#xyz123" }, { type: "invalid" }, { initialMinor: NaN }, { initialMinor: 1.5 }, { balanceMinor: 5 }]) assert.notEqual(accountValidation({ ...cash, ...patch }), null);
});

test("amounts are stored in hundredths for every currency, so switching only changes the sign", () => {
  assert.equal(toMinor(12.34), 1234);
  assert.equal(toMinor(0.1) + toMinor(0.2), toMinor(0.3));
  for (const currency of ["PHP", "USD", "JPY", "KRW"]) assert.equal(money(10000, currency), new Intl.NumberFormat(undefined, { style: "currency", currency }).format(100));
});

test("finance currency falls back to PHP for missing or unsupported values", () => {
  for (const value of [undefined, null, "", "php", "XYZ", 5]) assert.equal(financeCurrencyOrDefault(value), "PHP");
  assert.equal(financeCurrencyOrDefault("USD"), "USD");
});

test("only the Wise link in the finance currency stays, and dropped accounts are reported", () => {
  const byId = { php: cash, usd: bank, gone: { ...cash, deletedAt: "2026-01-01" } };
  assert.deepEqual(matchingWiseLinks({ PHP: "php", USD: "usd", EUR: "missing" }, byId, "PHP"), { live: { PHP: "php" }, dropped: ["usd"] });
  assert.deepEqual(matchingWiseLinks({ PHP: "php", USD: "usd" }, byId, "USD"), { live: { USD: "usd" }, dropped: ["php"] });
  assert.deepEqual(matchingWiseLinks({ PHP: "gone" }, byId, "PHP"), { live: {}, dropped: ["gone"] });
});

test("records require positive amounts, valid accounts and real dates", () => {
  for (const record of [expense, income, transfer]) assert.equal(recordValidation(record, accounts), null);
  for (const patch of [{ amountMinor: 0 }, { amountMinor: -1 }, { amountMinor: Infinity }, { amountMinor: 1.1 }, { accountId: "missing" }, { type: "invalid" }, { category: " " }, { date: "2026-02-30" }, { occurredAt: "invalid" }, { labels: [" "] }]) assert.notEqual(recordValidation({ ...expense, ...patch }, accounts), null);
});

test("transfers reject the same account, or a missing destination", () => {
  for (const destinationId of ["cash", "missing", null]) assert.match(recordValidation({ ...transfer, destinationId }, accounts), /two different accounts/);
  assert.deepEqual(balanceChanges(transfer), [["cash", -20000], ["bank", 20000]]);
});

test("recalculation rebuilds from the initial amount and all incoming and outgoing records", () => {
  const records = [expense, income, transfer];
  assert.equal(rebuiltBalance({ ...cash, balanceMinor: 0 }, records), 128766);
  assert.equal(rebuiltBalance({ ...bank, balanceMinor: 1 }, records), 220000);
  assert.equal(rebuiltBalance(cash, []), cash.initialMinor);
  assert.equal(balanceChanges(transfer).reduce((sum, [, change]) => sum + change, 0), 0);
});

test("statistics omit transfers and excluded accounts", () => {
  const records = [expense, income, transfer, { ...income, accountId: "bank" }];
  assert.deepEqual(financeStatistics(records, [cash, { ...bank, excludeFromStatistics: true }]), { income: 50000, expense: 1234 });
});

const mom = { ...cash, id: "mom", name: "Mom", type: "Debt", initialMinor: 0, balanceMinor: 0, excludeFromStatistics: true };
const debt = { ...expense, id: "debt", type: "debt", amountMinor: 500000, destinationId: "mom", category: "Debt", debtAction: "borrow" };

test("debt records move money between your account and the debt account", () => {
  assert.deepEqual(balanceChanges(debt), [["cash", 500000], ["mom", -500000]]);
  assert.deepEqual(balanceChanges({ ...debt, debtAction: "repay" }), [["cash", -500000], ["mom", 500000]]);
  assert.deepEqual(balanceChanges({ ...debt, debtAction: "lend" }), [["cash", -500000], ["mom", 500000]]);
  assert.deepEqual(balanceChanges({ ...debt, debtAction: "collect" }), [["cash", 500000], ["mom", -500000]]);
  const borrowed = rebuiltBalance(mom, [debt, { ...debt, id: "repay", debtAction: "repay", amountMinor: 200000 }]);
  assert.equal(borrowed, -300000);
  assert.equal(rebuiltBalance(cash, [debt, { ...debt, id: "repay", debtAction: "repay", amountMinor: 200000 }]), cash.initialMinor + 300000);
});

test("debt records require a debt account, one of your own accounts and a valid action", () => {
  const withMom = [...accounts, mom];
  for (const debtAction of ["borrow", "repay", "lend", "collect"]) assert.equal(recordValidation({ ...debt, debtAction }, withMom), null);
  assert.match(recordValidation({ ...debt, debtAction: undefined }, withMom), /borrow, repay, lend or collect/);
  assert.match(recordValidation({ ...debt, debtAction: "steal" }, withMom), /borrow, repay, lend or collect/);
  assert.match(recordValidation({ ...debt, destinationId: "bank" }, withMom), /debt account/);
  assert.match(recordValidation({ ...debt, destinationId: null }, withMom), /debt account/);
  assert.match(recordValidation({ ...debt, accountId: "mom", destinationId: "mom" }, withMom), /your own accounts/);
  assert.match(recordValidation({ ...debt, destinationId: "mom" }, [...accounts, { ...mom, deletedAt: "2026-01-01" }]), /debt account/);
  assert.match(recordValidation({ ...expense, accountId: "mom" }, withMom), /only be used in debt records/);
  assert.match(recordValidation({ ...transfer, destinationId: "mom" }, withMom), /only be used in debt records/);
});

test("debt accounts stay out of statistics and describe who owes whom", () => {
  assert.equal(accountValidation(mom), null);
  assert.match(accountValidation({ ...mom, excludeFromStatistics: false }), /always excluded/);
  assert.deepEqual(financeStatistics([expense, debt, { ...debt, id: "lend", debtAction: "lend" }], [cash, mom]), { income: 0, expense: 1234 });
  assert.equal(debtStatus({ ...mom, balanceMinor: -300000 }, "PHP"), `You owe ${new Intl.NumberFormat(undefined, { style: "currency", currency: "PHP" }).format(3000)}`);
  assert.equal(debtStatus({ ...mom, balanceMinor: 150000 }, "PHP"), `Owes you ${new Intl.NumberFormat(undefined, { style: "currency", currency: "PHP" }).format(1500)}`);
  assert.equal(debtStatus(mom, "PHP"), "Settled");
});

test("tasks linked to finance log one expense or income per checked-off day", () => {
  const finance = { type: "expense", accountId: "cash", amountMinor: 150000, category: "Bills", description: "" };
  const task = { id: "internet", title: "Pay internet", time: "09:30" };
  assert.equal(taskRecordId("internet", "2026-11-05"), "task-internet-2026-11-05");
  const now = new Date("2026-11-11T03:00:00Z");
  const today = taskRecord(task, "2026-11-11", finance, "2026-11-11", now);
  assert.equal(today.id, "task-internet-2026-11-11");
  assert.equal(today.occurredAt, now.toISOString());
  assert.equal(today.description, "Pay internet");
  assert.equal(today.taskId, "internet");
  assert.equal(recordValidation(today, accounts), null);
  assert.deepEqual(balanceChanges(today), [["cash", -150000]]);
  const past = taskRecord(task, "2026-11-05", { ...finance, type: "income", description: " Refund " }, "2026-11-11", now);
  assert.equal(past.date, "2026-11-05");
  assert.equal(past.occurredAt, new Date("2026-11-05T09:30:00").toISOString());
  assert.equal(past.description, "Refund");
  assert.deepEqual(balanceChanges(past), [["cash", 150000]]);
});

test("task finance settings need an own account, an amount and a category", () => {
  const finance = { type: "expense", accountId: "cash", amountMinor: 150000, category: "Bills", description: "" };
  const withMom = [...accounts, { ...cash, id: "mom", type: "Debt", excludeFromStatistics: true }, { ...cash, id: "old", deletedAt: "2026-01-01" }];
  assert.equal(taskFinanceValidation(finance, withMom), null);
  for (const [patch, pattern] of [[{ accountId: "mom" }, /account/], [{ accountId: "old" }, /account/], [{ accountId: "missing" }, /account/], [{ amountMinor: 0 }, /greater than zero/], [{ amountMinor: 1.5 }, /greater than zero/], [{ category: " " }, /category/], [{ type: "transfer" }, /expense or income/]]) {
    assert.match(taskFinanceValidation({ ...finance, ...patch }, withMom), pattern);
  }
});

test("emergency fund goal falls back to six months for missing or unsupported values", () => {
  assert.equal(DEFAULT_EMERGENCY_FUND_MONTHS, 6);
  assert.equal(emergencyFundMonthsOrDefault(undefined), 6);
  assert.equal(emergencyFundMonthsOrDefault(12), 12);
  assert.equal(emergencyFundMonthsOrDefault(24), 24);
  assert.equal(emergencyFundMonthsOrDefault(0), 6);
  assert.equal(emergencyFundMonthsOrDefault(13), 6);
  assert.equal(emergencyFundMonthsOrDefault(6.5), 6);
  assert.equal(emergencyFundMonthsOrDefault("12"), 6);
  assert.equal(DEFAULT_EMERGENCY_FUND_AVERAGE_MONTHS, 12);
  assert.equal(emergencyFundAverageMonthsOrDefault(undefined), 12);
  assert.equal(emergencyFundAverageMonthsOrDefault(3), 3);
  assert.equal(emergencyFundAverageMonthsOrDefault(1), 1);
  assert.equal(emergencyFundAverageMonthsOrDefault(18), 12);
  assert.equal(emergencyFundAverageMonthsOrDefault(0), 12);
  assert.equal(emergencyFundAverageMonthsOrDefault("6"), 12);
});

test("emergency fund divides counted balance by average spending over full past months", () => {
  const account = (id, balanceMinor, extra = {}) => ({ id, name: id, color: "#000000", type: "Cash", initialMinor: 0, balanceMinor, excludeFromStatistics: false, ...extra });
  const accounts = [account("a", 60000), account("b", 30000), account("x", 999999, { excludeFromStatistics: true }), account("d", 5000, { deletedAt: "2026-01-01" })];
  const expense = (date, amountMinor, accountId = "a") => ({ type: "expense", accountId, date, amountMinor });
  const records = [expense("2026-09-03", 10000), expense("2026-10-20", 20000, "b"), expense("2026-11-02", 50000), expense("2026-10-01", 7000, "x"), { type: "income", accountId: "a", date: "2026-10-05", amountMinor: 90000 }, expense("2025-01-01", 1000)];
  const fund = emergencyFund(accounts, records, 6, 12, "2026-11-14", "PHP");
  assert.equal(fund.currency, "PHP");
  assert.equal(fund.basis, "average");
  const byBudget = emergencyFund(accounts, records, 6, 12, "2026-11-14", "USD", 45000);
  assert.deepEqual([byBudget.currency, byBudget.basis, byBudget.average, byBudget.months], ["USD", "budget", 45000, 2]);
  assert.equal(fund.accountCount, 2);
  assert.equal(fund.balance, 90000);
  assert.equal(fund.monthsCovered, 2);
  assert.equal(fund.average, 15000);
  assert.equal(fund.months, 6);
  assert.equal(fund.shown, 6);
  assert.equal(fund.status, "good");
  assert.equal(emergencyFund(accounts, records, 12, 12, "2026-11-14", "PHP").status, "fair");
  assert.equal(emergencyFund(accounts, records, 1, 1, "2026-11-14", "PHP").average, 20000);
  assert.equal(emergencyFund(accounts, [], 6, 12, "2026-11-14", "PHP").status, "neutral");
  assert.equal(emergencyFund([account("x", 1, { excludeFromStatistics: true })], [], 6, 12, "2026-11-14", "PHP"), null);
  assert.equal(emergencyFundSince("2026-02-10", 3), "2025-11-01");
  assert.equal(emergencyFundSince("2026-11-14", 12), "2025-11-01");
});

test("emergency fund history and outlook cover the averaged months", () => {
  const accounts = [{ id: "a", name: "a", color: "#000000", type: "Cash", initialMinor: 0, balanceMinor: 30000, excludeFromStatistics: false }];
  const records = [
    { type: "expense", accountId: "a", date: "2026-09-03", amountMinor: 10000 },
    { type: "income", accountId: "a", date: "2026-09-15", amountMinor: 25000 },
    { type: "expense", accountId: "a", date: "2026-10-20", amountMinor: 10000 },
    { type: "income", accountId: "a", date: "2026-10-01", amountMinor: 15000 },
    { type: "income", accountId: "a", date: "2026-11-01", amountMinor: 99999 },
  ];
  const fund = emergencyFund(accounts, records, 6, 12, "2026-11-14", "PHP");
  assert.deepEqual(fund.history, [{ month: "2026-09", expense: 10000, income: 25000 }, { month: "2026-10", expense: 10000, income: 15000 }]);
  assert.equal(fund.averageIncome, 20000);
  assert.deepEqual(emergencyFundOutlook(fund, "2026-11-14"), { target: 60000, gap: 30000, saving: 10000, savingsRate: 0.5, goalMonth: "2027-02" });
  assert.equal(emergencyFundOutlook({ ...fund, balance: 70000 }, "2026-11-14").goalMonth, null);
  assert.equal(emergencyFundOutlook({ ...fund, averageIncome: 5000 }, "2026-11-14").goalMonth, null);
  assert.equal(emergencyFundOutlook({ ...fund, average: 0 }, "2026-11-14"), null);
  assert.equal(emergencyFundOutlook({ ...fund, averageIncome: 0 }, "2026-11-14").savingsRate, null);
});

test("people are ordered by their most recent debt record", () => {
  const person = (id) => ({ id, name: id, color: "#000000", type: "Debt", initialMinor: 0, balanceMinor: 0, excludeFromStatistics: true });
  const records = [
    { type: "debt", destinationId: "mom", occurredAt: "2026-10-01T10:00:00.000Z" },
    { type: "debt", destinationId: "friend", occurredAt: "2026-11-02T10:00:00.000Z" },
    { type: "debt", destinationId: "mom", occurredAt: "2026-11-01T10:00:00.000Z" },
    { type: "transfer", destinationId: "none", occurredAt: "2026-12-01T10:00:00.000Z" },
  ];
  assert.deepEqual(sortByLatestDebtRecord([person("none"), person("mom"), person("friend"), person("aunt")], records).map((item) => item.id), ["friend", "mom", "none", "aunt"]);
});

test("Wise amounts are parsed with their sign and currency", () => {
  assert.deepEqual(parseWiseAmount("150 JPY"), { value: 150, currency: "JPY", sign: 0 });
  assert.deepEqual(parseWiseAmount("<positive>+ 1,234.50 PHP</positive>"), { value: 1234.5, currency: "PHP", sign: 1 });
  assert.deepEqual(parseWiseAmount("<negative>- 10.12 USD</negative>"), { value: 10.12, currency: "USD", sign: -1 });
  assert.equal(parseWiseAmount(""), null);
  assert.equal(parseWiseAmount(undefined), null);
});

test("Wise activities become records on the matching currency account", () => {
  const accounts = { PHP: "wise-php", USD: "wise-usd" };
  const activity = (extra) => ({ id: "A1", type: "CARD_PAYMENT", title: "<strong>Jollibee</strong>", description: "Spent by you", primaryAmount: "250.75 PHP", secondaryAmount: "", status: "COMPLETED", createdOn: "2026-11-16T04:30:00.000Z", ...extra });
  assert.deepEqual(wiseRecord(activity({}), accounts, "2026-11-16", "wise-1"), { id: "wise-1", type: "expense", amountMinor: 25075, accountId: "wise-php", destinationId: null, category: "others--missing", labels: [], date: "2026-11-16", occurredAt: "2026-11-16T04:30:00.000Z", description: "Jollibee", debtAction: null, wiseId: "A1" });
  assert.equal(wiseRecord(activity({ primaryAmount: "1,000 JPY", secondaryAmount: "6.80 USD" }), accounts, "2026-11-16", "x").accountId, "wise-usd");
  assert.equal(wiseRecord(activity({ primaryAmount: "1,000 JPY" }), accounts, "2026-11-16", "x"), null);
  assert.equal(wiseRecord(activity({ type: "BALANCE_DEPOSIT", primaryAmount: "500 PHP" }), accounts, "2026-11-16", "x").type, "income");
  assert.equal(wiseRecord(activity({ primaryAmount: "<positive>+ 99 PHP</positive>" }), accounts, "2026-11-16", "x").type, "income");
  assert.equal(wiseRecord(activity({ status: "IN_PROGRESS" }), accounts, "2026-11-16", "x").type, "expense");
  assert.equal(wiseRecord(activity({ type: "TRANSFER", status: "IN_PROGRESS" }), accounts, "2026-11-16", "x"), null);
  assert.equal(wiseRecord(activity({ status: "CANCELLED" }), accounts, "2026-11-16", "x"), "remove");
  assert.equal(wiseRecord(activity({ type: "INTERBALANCE" }), accounts, "2026-11-16", "x"), null);
  assert.equal(wiseRecord(activity({ primaryAmount: "0 PHP" }), accounts, "2026-11-16", "x"), null);
});

test("debt progress counts repayments and collections for visible people only", () => {
  const person = (id, balanceMinor, extra = {}) => ({ id, name: id, color: "#000000", type: "Debt", initialMinor: 0, balanceMinor, excludeFromStatistics: true, ...extra });
  const debt = (destinationId, debtAction, amountMinor) => ({ type: "debt", destinationId, debtAction, amountMinor });
  const accounts = [person("mom", -300000), person("ana", 50000), person("old", -900000, { hiddenAt: "2026-01-01" }), person("gone", -1, { deletedAt: "2026-01-01" }), { ...person("cash", 999), type: "Cash" }];
  const records = [debt("mom", "borrow", 500000), debt("mom", "repay", 200000), debt("ana", "lend", 100000), debt("ana", "collect", 50000), debt("old", "repay", 777), { type: "expense", destinationId: null, amountMinor: 5 }];
  const progress = debtProgress(accounts, records);
  assert.deepEqual(progress.owe, { settled: 200000, remaining: 300000, total: 500000, progress: 0.4 });
  assert.deepEqual(progress.owed, { settled: 50000, remaining: 50000, total: 100000, progress: 0.5 });
  assert.equal(debtProgress([person("x", 0, { hiddenAt: "y" })], []), null);
  assert.equal(debtProgress([person("x", 0)], []).owe.progress, null);
});
