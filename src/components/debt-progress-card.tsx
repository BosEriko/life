"use client";

import { useState } from "react";
import { Button, Card, Dropdown, Flex, Typography, theme } from "antd";
import { DownOutlined, InfoCircleOutlined, InteractionOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { accountTextColor, currencyDigits, debtProgress, money, type FinanceAccount, type FinanceRecord, FINANCE_STATUS_COLORS } from "@/lib/finance";
import { Tip } from "@/components/tip";
import { MeterBar, type MeterMark } from "@/components/meter-bar";

const STOPS = [FINANCE_STATUS_COLORS.low, FINANCE_STATUS_COLORS.fair, FINANCE_STATUS_COLORS.good];
const PAYOFF_MONTHS = [3, 6, 12, 18, 24, 36, 48, 60];
const PAYOFF_KEY = "debt-payoff-months";

function loadPayoffMonths() {
  try {
    const value = Number(window.localStorage.getItem(PAYOFF_KEY));
    return PAYOFF_MONTHS.includes(value) ? value : 12;
  } catch {
    return 12;
  }
}

function savePayoffMonths(months: number) {
  try {
    window.localStorage.setItem(PAYOFF_KEY, String(months));
  } catch {
    return;
  }
}

const START_KEY = "debt-payoff-start";
const START_CHOICES = 13;

function thisMonth() {
  return dayjs().format("YYYY-MM");
}

function loadPayoffStart() {
  try {
    const value = window.localStorage.getItem(START_KEY) ?? "";
    return /^\d{4}-\d{2}$/.test(value) && value >= thisMonth() ? value : thisMonth();
  } catch {
    return thisMonth();
  }
}

function savePayoffStart(month: string) {
  try {
    window.localStorage.setItem(START_KEY, month);
  } catch {
    return;
  }
}

function monthsText(months: number) {
  return `${months} ${months === 1 ? "month" : "months"}`;
}

function progressColor(progress: number) {
  const scaled = Math.min(1, Math.max(0, progress)) * (STOPS.length - 1);
  const index = Math.min(STOPS.length - 2, Math.floor(scaled));
  const mix = scaled - index;
  const channels = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  const [from, to] = [channels(STOPS[index]), channels(STOPS[index + 1])];
  return `#${from.map((value, channel) => Math.round(value + (to[channel] - value) * mix).toString(16).padStart(2, "0")).join("")}`;
}

type Side = NonNullable<ReturnType<typeof debtProgress>>["owe"];

export function DebtProgressCard({ accounts, records }: { accounts: FinanceAccount[]; records: FinanceRecord[] }) {
  const { token } = theme.useToken();
  const [months, setMonths] = useState(loadPayoffMonths);
  const [savedStart, setStart] = useState(loadPayoffStart);
  const start = savedStart >= thisMonth() ? savedStart : thisMonth();
  const startChoices = Array.from({ length: START_CHOICES }, (_, index) => dayjs().add(index, "month").format("YYYY-MM"));
  const progress = debtProgress(accounts, records);
  if (!progress || (progress.owe.total === 0 && progress.owed.total === 0)) return null;
  const { currency } = progress;
  const color = progressColor((progress.owe.total > 0 ? progress.owe.progress : progress.owed.progress) ?? 0);
  const formula = `Only people who aren't hidden, in ${currency}${progress.otherCurrencies ? ` (${progress.otherCurrencies} in other currencies left out)` : ""}. Paid is everything you've repaid them; collected is everything they've paid you back. The rest is what's still open. The monthly amount splits what's left evenly over the months you pick, rounded up.`;
  const pillStyle = { color: "inherit", fontWeight: 600, background: "rgba(0, 0, 0, 0.22)", borderRadius: 999, paddingInline: 10 };
  const choose = (value: number) => { setMonths(value); savePayoffMonths(value); };
  const chooseStart = (value: string) => { setStart(value); savePayoffStart(value); };
  const monthLabel = (value: string) => dayjs(`${value}-01`).format("MMM YYYY");

  return (
    <Card role="status" styles={{ body: { padding: 20 } }} style={{ marginBottom: 24, position: "relative", overflow: "hidden", background: color, borderColor: color, color: accountTextColor(color), transition: "background 300ms ease", boxShadow: token.boxShadowTertiary }}>
      <InteractionOutlined aria-hidden style={{ position: "absolute", right: -10, bottom: -13, fontSize: 96, opacity: 0.14, pointerEvents: "none" }} />
      <div style={{ position: "relative" }}>
        <Flex align="center" justify="space-between" gap={8} wrap>
          <Flex align="center" gap={10} wrap>
            <Typography.Text strong style={{ color: "inherit" }}><InteractionOutlined style={{ marginRight: 8 }} />Debt progress</Typography.Text>
            <Tip title={formula} placement="bottom">
              <InfoCircleOutlined aria-label={formula} style={{ opacity: 0.85, cursor: "help" }} />
            </Tip>
          </Flex>
          <Flex align="center" gap={8} wrap>
            <Dropdown trigger={["click"]} menu={{ items: startChoices.map((value) => ({ key: value, label: monthLabel(value) })), selectable: true, selectedKeys: [start], onClick: ({ key }) => chooseStart(key), className: "thin-scroll", style: { maxHeight: 280, overflowY: "auto" } }}>
              <Button type="text" size="small" aria-label={`Starting: ${monthLabel(start)}. Change`} style={pillStyle}>
                Starting: {monthLabel(start)} <DownOutlined style={{ fontSize: 10 }} />
              </Button>
            </Dropdown>
            <Dropdown trigger={["click"]} menu={{ items: PAYOFF_MONTHS.map((value) => ({ key: String(value), label: monthsText(value) })), selectable: true, selectedKeys: [String(months)], onClick: ({ key }) => choose(Number(key)) }}>
              <Button type="text" size="small" aria-label={`Pay off in: ${monthsText(months)}. Change`} style={pillStyle}>
                Pay off in: {monthsText(months)} <DownOutlined style={{ fontSize: 10 }} />
              </Button>
            </Dropdown>
          </Flex>
        </Flex>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 24, marginTop: 16 }}>
          {progress.owe.total > 0 && <Meter title="You owe" done="paid" plan="Pay" side={progress.owe} currency={currency} months={months} start={start} />}
          {progress.owed.total > 0 && <Meter title="Owed to you" done="collected" plan="Collect" side={progress.owed} currency={currency} months={months} start={start} />}
        </div>
      </div>
    </Card>
  );
}

function planMarks(side: Side, months: number, start: string, monthly: number, currency: string, done: string): MeterMark[] {
  const checkpoints = [...new Set([0.25, 0.5, 0.75].map((share) => Math.round(months * share)))].filter((count) => count > 0 && count < months);
  const monthOf = (count: number) => dayjs(`${start}-01`).add(count - 1, "month").format("MMM YYYY");
  const at = (count: number) => (side.settled + Math.min(side.remaining, count * monthly)) / side.total;
  return [
    ...checkpoints.map((count) => ({ at: at(count), label: monthOf(count), title: `By ${monthOf(count)}: ${money(Math.min(side.total, side.settled + count * monthly), currency)} ${done}` })),
    { at: 1, kind: "label" as const, label: monthOf(months) },
  ];
}

function Meter({ title, done, plan, side, currency, months, start }: { title: string; done: string; plan: string; side: Side; currency: string; months: number; start: string }) {
  const percent = Math.round((side.progress ?? 0) * 100);
  const unit = 10 ** currencyDigits(currency);
  const monthly = Math.ceil(side.remaining / months / unit) * unit;
  return (
    <div style={{ minWidth: 0 }}>
      <Flex justify="space-between" align="baseline" gap={8} wrap>
        <span style={{ fontSize: 12, opacity: 0.9 }}>{title}</span>
        <span style={{ fontWeight: 600 }}>{side.remaining > 0 ? `${money(side.remaining, currency)} left` : "All settled"}</span>
      </Flex>
      <MeterBar role="meter" aria-label={`${title}: ${percent}% ${done}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} solid style={{ marginTop: 8 }}
        fills={[{ ratio: side.progress ?? 0 }]}
        marks={side.remaining > 0 ? planMarks(side, months, start, monthly, currency, done) : []} />
      <Flex justify="space-between" align="baseline" gap={8} wrap style={{ marginTop: 6, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
        <span style={{ opacity: 0.9, overflowWrap: "anywhere" }}>{money(side.settled, currency)} of {money(side.total, currency)} {done} · {percent}%</span>
        {side.remaining > 0 && <span style={{ marginLeft: "auto", textAlign: "right", fontWeight: 600, overflowWrap: "anywhere" }}>{plan} {money(monthly, currency)}/month from {dayjs(`${start}-01`).format("MMM YYYY")} to settle it by {dayjs(`${start}-01`).add(months - 1, "month").format("MMM YYYY")}</span>}
      </Flex>
    </div>
  );
}
