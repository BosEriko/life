"use client";

import { App, Button, Card, Dropdown, Flex, Typography, theme } from "antd";
import { AimOutlined, CheckCircleOutlined, DownOutlined, ExclamationCircleOutlined, FieldTimeOutlined, InfoCircleOutlined, SafetyOutlined, ShoppingOutlined, WalletOutlined, WarningOutlined } from "@ant-design/icons";
import { useAuth } from "@/components/auth-provider";
import { useHealthData } from "@/components/health-data-provider";
import { accountTextColor, EMERGENCY_FUND_AVERAGE_MONTHS, FINANCE_STATUS_COLORS, EMERGENCY_FUND_MONTHS, emergencyFund, money, type EmergencyFund } from "@/lib/finance";
import { monthlyBudgetTotal } from "@/lib/finance-budgets";
import { setEmergencyFundBasis, setEmergencyFundMonths } from "@/models/users/finance";
import { Tip } from "@/components/tip";
import { MeterBar } from "@/components/meter-bar";
import { todayKey } from "@/models/users/dailies";


export function EmergencyFundBanner() {
  const { message } = App.useApp();
  const { user } = useAuth();
  const { financeAccounts, financeRecords, financeBudgets, financeJobLossMode, financeEmergencyFundMonths: goal, financeEmergencyFundAverageMonths: period, financeEmergencyFundUseBudget: useBudget } = useHealthData();
  const fund = emergencyFund(financeAccounts, financeRecords, goal, period, todayKey(), useBudget ? (currency) => monthlyBudgetTotal(financeBudgets, currency, financeJobLossMode) : null);
  if (!fund) return null;
  const chooseGoal = (months: number) => {
    if (user) void setEmergencyFundMonths(user.uid, months).catch(() => message.error("Could not save your emergency fund goal."));
  };
  const choosePeriod = (basis: "budget" | number) => {
    if (user) void setEmergencyFundBasis(user.uid, basis).catch(() => message.error("Could not save your averaging period."));
  };
  const hasMonthlyBudget = monthlyBudgetTotal(financeBudgets, fund.currency, financeJobLossMode) !== null;
  return <EmergencyFundCard fund={fund} onGoal={chooseGoal} onPeriod={choosePeriod} hasMonthlyBudget={hasMonthlyBudget} />;
}

export function EmergencyFundCard({ fund, onGoal, onPeriod, ownerName, hasMonthlyBudget = false }: { fund: EmergencyFund; onGoal?: (months: number) => void; onPeriod?: (basis: "budget" | number) => void; ownerName?: string; hasMonthlyBudget?: boolean }) {
  const { token } = theme.useToken();
  const { currency, accountCount: count, balance, monthsCovered, average, months, shown, status, goal, period } = fund;
  const byBudget = fund.basis === "budget";
  const basisText = byBudget ? "Monthly budget" : `Average: ${monthsText(period)}`;
  const target = average * goal;
  const targetPercent = target > 0 ? Math.max(0, Math.floor((balance / target) * 100)) : 0;
  const color = FINANCE_STATUS_COLORS[status];
  const Icon = status === "good" ? CheckCircleOutlined : status === "fair" ? ExclamationCircleOutlined : status === "low" ? WarningOutlined : CheckCircleOutlined;
  const label = status === "good" ? "Healthy" : status === "fair" ? "Building" : status === "low" ? "Low" : null;

  const textColor = accountTextColor(color);
  const accountCount = `${count} ${count === 1 ? "account" : "accounts"}`;
  const whose = ownerName ? `${ownerName}'s` : "your";
  const targetTip = `${ownerName ? `${ownerName}'s` : "Your"} balance is ${targetPercent}% of the target. Target = ${byBudget ? "monthly budget" : "average monthly spending"} × ${monthsText(goal)} goal.`;
  const divisor = byBudget ? `${whose} monthly budgets in ${currency} added up, with budgets frozen by Jobless Mode counted as zero` : `${whose} average monthly spending from those accounts over the last ${monthsCovered === 1 ? "full month" : `${monthsCovered} full months`} (up to ${monthsText(period)}, not counting this month)`;
  const formula = `Total balance of ${whose} ${accountCount} in ${currency} that count toward statistics ÷ ${divisor}. ${ownerName ? `${ownerName}'s` : "Your"} goal is ${monthsText(goal)}: reaching it is healthy, at least half of it is building, and under half is low.`;
  const pillStyle = { color: "inherit", fontWeight: 600, background: "rgba(0, 0, 0, 0.22)", borderRadius: 999, paddingInline: 10 };
  const staticPill = { ...pillStyle, display: "inline-flex", alignItems: "center", height: 24, fontSize: 14 };

  return (
    <Card
      data-tour={onGoal ? "finance-emergency" : undefined}
      role="status"
      styles={{ body: { padding: 20 } }}
      style={{ marginBottom: 24, position: "relative", overflow: "hidden", background: color, borderColor: color, color: textColor, boxShadow: token.boxShadowTertiary }}
    >
      <SafetyOutlined aria-hidden style={{ position: "absolute", right: -10, bottom: -13, fontSize: 96, opacity: 0.14, pointerEvents: "none" }} />
      <div style={{ position: "relative" }}>
        <Flex align="center" justify="space-between" gap={8} wrap>
          <Flex align="center" gap={10} wrap>
            <Typography.Text strong style={{ color: "inherit" }}><Icon style={{ marginRight: 8 }} />Emergency fund</Typography.Text>
            {label && <span style={{ padding: "2px 10px", borderRadius: 999, background: "rgba(0, 0, 0, 0.22)", fontSize: 12, fontWeight: 600 }}>{label}</span>}
            <Tip title={formula} placement="bottom">
              <InfoCircleOutlined aria-label={formula} style={{ opacity: 0.85, cursor: "help" }} />
            </Tip>
          </Flex>
          <Flex align="center" gap={8} wrap>
            {onPeriod ? <Dropdown trigger={["click"]} menu={{ items: [{ key: "budget", label: hasMonthlyBudget ? "Monthly budget" : "Monthly budget (add a monthly budget first)", disabled: !hasMonthlyBudget }, { type: "divider" as const }, ...EMERGENCY_FUND_AVERAGE_MONTHS.map((value) => ({ key: String(value), label: `Average: ${monthsText(value)}` }))], selectable: true, selectedKeys: [byBudget ? "budget" : String(period)], onClick: ({ key }) => onPeriod(key === "budget" ? "budget" : Number(key)) }}>
              <Button type="text" size="small" aria-label={`Spending based on: ${basisText}. Change`} style={pillStyle}>
                {basisText} <DownOutlined style={{ fontSize: 10 }} />
              </Button>
            </Dropdown> : <span style={staticPill}>{basisText}</span>}
            {onGoal ? <Dropdown trigger={["click"]} menu={{ items: EMERGENCY_FUND_MONTHS.map((value) => ({ key: String(value), label: monthsText(value) })), selectable: true, selectedKeys: [String(goal)], onClick: ({ key }) => onGoal(Number(key)), className: "thin-scroll", style: { maxHeight: 280, overflowY: "auto" } }}>
              <Button type="text" size="small" aria-label={`Emergency fund goal: ${monthsText(goal)}. Change goal`} style={pillStyle}>
                Goal: {monthsText(goal)} <DownOutlined style={{ fontSize: 10 }} />
              </Button>
            </Dropdown> : <span style={staticPill}>Goal: {monthsText(goal)}</span>}
          </Flex>
        </Flex>
        {shown === null && <Typography.Text style={{ display: "block", color: "inherit", fontSize: 16, marginTop: 14 }}>{byBudget ? (ownerName ? `${ownerName}'s monthly budgets add up to zero right now.` : "Your monthly budgets add up to zero right now, so there's nothing to divide by.") : ownerName ? `${ownerName} hasn't logged enough expenses yet to work out how many months their money would last.` : "Log your expenses to see how many months your money would last."}</Typography.Text>}
        <Flex gap={32} wrap style={{ marginTop: 14 }}>
          {shown !== null && <Stat icon={<FieldTimeOutlined />} label="Coverage" value={monthsText(shown)} />}
          <Stat icon={<WalletOutlined />} label="Balance" value={money(balance, currency)} />
          {average > 0 && <Stat icon={<ShoppingOutlined />} label={byBudget ? "Monthly budget" : "Average spending"} value={`${money(average, currency)}/month`} />}
          {target > 0 && <Stat icon={<AimOutlined />} label="Target budget" value={<>{money(target, currency)} <Tip title={targetTip}><span style={{ fontWeight: 400, opacity: 0.9, cursor: "help" }}>({targetPercent}%)</span></Tip></>} />}
        </Flex>
        {months !== null && <div style={{ marginTop: 18 }}><GoalMeter months={months} goal={goal} whose={whose} /></div>}
      </div>
    </Card>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, opacity: 0.9 }}><span style={{ marginRight: 6 }}>{icon}</span>{label}</div>
      <div style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" }}>{value}</div>
    </div>
  );
}

function monthsText(months: number) {
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(months)} ${months === 1 ? "month" : "months"}`;
}

function GoalMeter({ months, goal, whose }: { months: number; goal: number; whose: string }) {
  const progress = Math.min(1, months / goal);
  return (
    <div role="meter" aria-label={`Progress toward ${whose} ${monthsText(goal)} emergency fund goal`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, Math.round(months * 10) / 10)} style={{ minWidth: 0 }}>
      <MeterBar solid fills={[{ ratio: progress }]} marks={[{ at: 0.5 }]} />
      <Flex justify="space-between" aria-hidden style={{ fontSize: 12, opacity: 0.9, marginTop: 6 }}>
        <span>0</span>
        <span>{monthsText(goal / 2)}</span>
        <span>{goal}+ months goal</span>
      </Flex>
    </div>
  );
}
