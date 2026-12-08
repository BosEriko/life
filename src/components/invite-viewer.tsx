"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Card, Flex, Result, Spin, Table, Typography, theme } from "antd";
import type { TableProps } from "antd";
import { Line } from "@ant-design/charts";
import Link from "next/link";
import dayjs from "dayjs";
import { Icon } from "@/components/icon";
import { IdealTip, idealTipProps } from "@/components/ideal-tip";
import { useIsDark } from "@/components/theme-provider";
import { accentColor } from "@/lib/accents";
import {
  EMPTY_IDEALS,
  evaluateIdeal,
  type Ideals,
  type IdealRange,
} from "@/models/users/ideals";
import {
  convertRange,
  DEFAULT_UNITS,
  formatVolume,
  formatWeight,
  fromKg,
  fromMl,
  isVolumeUnit,
  isWeightUnit,
  volumeSuffix,
  weightSuffix,
  type VolumeUnit,
  type WeightUnit,
} from "@/lib/units";
import { PageHeading } from "@/components/page-heading";
import { EmergencyFundCard } from "@/components/emergency-fund-banner";
import { currencyDigits, emergencyFundOutlook, money, type EmergencyFund } from "@/lib/finance";
import type { MonthPoint } from "@/components/finance-month-chart";
import dynamic from "next/dynamic";

const FinanceMonthChart = dynamic(() => import("@/components/finance-month-chart").then((mod) => mod.FinanceMonthChart), { ssr: false, loading: () => <Flex justify="center" style={{ padding: 40 }}><Spin /></Flex> });

type DailyRow = {
  date: string;
  weight: number | null;
  systolic: number | null;
  diastolic: number | null;
  water: number | null;
  calories: number;
  sodium: number;
  intakeCount: number;
};

type FundPayload = {
  kind: "emergencyFund";
  ownerName: string;
  fund: EmergencyFund | null;
  today: string;
  asOf: string;
  link: InvitePayload["link"];
};

type InvitePayload = {
  kind?: "health";
  ownerName: string;
  weightUnit: string | null;
  volumeUnit: string | null;
  count: number;
  dailies: DailyRow[];
  ideals: Ideals;
  link: {
    label: string | null;
    expiresAt: number | null;
    remainingUses: number | null;
  };
};

type ViewState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; data: InvitePayload | FundPayload };

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function TipValue({
  text,
  isAbove,
  isBelow,
  message,
}: {
  text: string;
  isAbove: boolean;
  isBelow: boolean;
  message?: string;
}) {
  const { token } = theme.useToken();
  const off = isAbove || isBelow;
  return (
    <IdealTip isAbove={isAbove} isBelow={isBelow} message={message}>
      <span
        style={{
          color: off ? token.colorError : undefined,
          cursor: off ? "help" : undefined,
        }}
      >
        {text}
      </span>
    </IdealTip>
  );
}

type ChartPoint = { date: string; value: number; series: string };
type Guide = { value: number; label: string };

function buildGuides(range: IdealRange, prefix: string): Guide[] {
  const out: Guide[] = [];
  if (range.min != null) {
    out.push({ value: range.min, label: `${prefix}min ${range.min}` });
  }
  if (range.max != null) {
    out.push({ value: range.max, label: `${prefix}max ${range.max}` });
  }
  return out;
}

function computeYDomain(
  points: ChartPoint[],
  guides: Guide[],
): { domainMin: number; domainMax: number } | undefined {
  const values = [
    ...points.map((point) => point.value),
    ...guides.map((guide) => guide.value),
  ];
  if (values.length === 0) return undefined;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.08 || 1;
  return { domainMin: lo - pad, domainMax: hi + pad };
}

function ChartCard({
  title,
  points,
  guides,
  colorRange,
  legend,
  isDark,
}: {
  title: string;
  points: ChartPoint[];
  guides: Guide[];
  colorRange: string[];
  legend: boolean;
  isDark: boolean;
}) {
  const { token } = theme.useToken();

  const annotations = guides.map((line) => ({
    type: "lineY" as const,
    data: [line.value],
    style: {
      stroke: token.colorTextSecondary,
      strokeOpacity: 0.4,
      lineWidth: 1,
      lineDash: [4, 4] as [number, number],
    },
    labels: [
      {
        text: line.label,
        position: "right" as const,
        textAlign: "end" as const,
        dx: -4,
        dy: -4,
        fill: token.colorTextSecondary,
        fillOpacity: 0.65,
        fontSize: 10,
      },
    ],
    tooltip: false,
  }));

  return (
    <Card
      size="small"
      style={{
        borderColor: token.colorBorderSecondary,
        borderRadius: token.borderRadiusLG,
      }}
    >
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {title}
      </Typography.Text>
      {points.length < 2 ? (
        <Flex align="center" justify="center" style={{ height: 180 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Not enough data.
          </Typography.Text>
        </Flex>
      ) : (
        <Line
          data={points}
          xField="date"
          yField="value"
          colorField="series"
          autoFit
          height={180}
          theme={isDark ? "classicDark" : "classic"}
          legend={legend ? { color: { position: "top" } } : false}
          scale={{ color: { range: colorRange }, y: computeYDomain(points, guides) }}
          annotations={annotations.length > 0 ? annotations : undefined}
          axis={{
            x: {
              tickCount: 4,
              labelFormatter: (value: string) => dayjs(value).format("M/D"),
            },
            y: { title: null },
          }}
          style={{ lineWidth: 2 }}
        />
      )}
    </Card>
  );
}

function StatCard({ label, value }: { label: string; value: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <Card
      styles={{ body: { padding: 18 } }}
      style={{ minHeight: 112 }}
    >
      <Typography.Text type="secondary" strong style={{ fontSize: 12 }}>
        {label}
      </Typography.Text>
      <div
        style={{
          fontSize: 24,
          lineHeight: 1.3,
          marginTop: 18,
          color: token.colorText,
        }}
      >
        {value}
      </div>
    </Card>
  );
}

const INCOME_COLOR = { light: "#0f9488", dark: "#28a0a0" };
const EXPENSE_COLOR = { light: "#a8502c", dark: "#d4643a" };

function FundDetails({ fund, today, isDark }: { fund: EmergencyFund; today: string; isDark: boolean }) {
  const { token } = theme.useToken();
  const outlook = emergencyFundOutlook(fund, today);
  const mode = isDark ? "dark" : "light";
  const scale = 10 ** currencyDigits(fund.currency);
  const goalText = `${fund.goal} ${fund.goal === 1 ? "month" : "months"}`;
  const chart: MonthPoint[] = fund.history.flatMap((month) => {
    const label = dayjs(`${month.month}-01`).format("MMM YY");
    return [
      { month: label, type: "Income" as const, value: month.income / scale },
      { month: label, type: "Expenses" as const, value: month.expense / scale },
    ];
  });
  const hint = (text: string) => (
    <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 6 }}>{text}</Typography.Text>
  );

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 12, marginBottom: 24 }}>
        <StatCard
          label="Gap to goal"
          value={outlook === null ? "—" : outlook.gap > 0 ? (
            <>{money(outlook.gap, fund.currency)}{hint(`more to reach ${goalText} (${money(outlook.target, fund.currency)})`)}</>
          ) : (
            <span style={{ color: token.colorSuccess }}>Goal reached{hint(`${money(-outlook.gap, fund.currency)} above the ${goalText} target`)}</span>
          )}
        />
        <StatCard
          label="Saving pace"
          value={outlook === null ? "—" : outlook.saving >= 0 ? (
            <>{money(outlook.saving, fund.currency)}/month{hint(outlook.savingsRate !== null ? `Keeps ${Math.round(outlook.savingsRate * 100)}% of income on average` : "Average income minus spending")}</>
          ) : (
            <span style={{ color: token.colorError }}>−{money(-outlook.saving, fund.currency)}/month{hint("Spending more than income on average")}</span>
          )}
        />
        <StatCard
          label="Goal reached by"
          value={outlook === null ? "—" : outlook.gap <= 0 ? "Already there" : outlook.goalMonth ? (
            <>{dayjs(`${outlook.goalMonth}-01`).format("MMM YYYY")}{hint("At the current saving pace")}</>
          ) : (
            <>—{hint("Not on track at the current pace")}</>
          )}
        />
      </div>
      {chart.length > 0 && (
        <Card size="small" style={{ borderColor: token.colorBorderSecondary, borderRadius: token.borderRadiusLG }}>
          <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>Income vs spending by month</Typography.Text>
          {fund.average > 0 && <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>Dashed line: {fund.basis === "budget" ? "monthly budget" : "average spending"} of {money(fund.average, fund.currency)}/month</Typography.Text>}
          <FinanceMonthChart
            data={chart}
            currency={fund.currency}
            colors={[INCOME_COLOR[mode], EXPENSE_COLOR[mode]]}
            isDark={isDark}
            average={fund.average > 0 ? fund.average / scale : undefined}
          />
        </Card>
      )}
    </>
  );
}

function SharedHeader({ expiresAt }: { expiresAt: number | null }) {
  const { token } = theme.useToken();
  return (
    <header
      style={{
        background: token.colorBgContainer,
        borderBottom: `1px solid ${token.colorBorderSecondary}`,
      }}
    >
      <Flex
        align="center"
        justify="space-between"
        gap={12}
        wrap
        style={{ maxWidth: 1240, margin: "0 auto", padding: "14px 20px", minHeight: 60 }}
      >
        <Flex align="center" gap={10}>
          <div
            style={{
              width: 32,
              height: 32,
              flexShrink: 0,
              borderRadius: 9,
              background: token.colorPrimary,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon
              name="brand"
              style={{
                margin: 0,
                opacity: 1,
                color: token.colorTextLightSolid,
                fontSize: 15,
              }}
            />
          </div>
          <Typography.Text style={{ fontSize: 15, fontWeight: 800 }}>
            Life Tracker · shared, read-only
          </Typography.Text>
        </Flex>
        {expiresAt ? (
          <span
            style={{
              padding: "4px 10px",
              borderRadius: 999,
              fontSize: 11,
              background: token.colorFillSecondary,
              color: token.colorTextSecondary,
            }}
          >
            Expires {dayjs(expiresAt).format("MMM D, h:mm A")}
          </span>
        ) : null}
      </Flex>
    </header>
  );
}

export function InviteViewer({ code }: { code: string }) {
  const isDark = useIsDark();
  const [state, setState] = useState<ViewState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    fetch(`/api/s/${code}`)
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
        } & Partial<InvitePayload>;
        if (!active) return;
        if (!res.ok) {
          setState({
            status: "error",
            message: body.error ?? "This link is no longer valid.",
          });
          return;
        }
        setState({ status: "ok", data: body as InvitePayload | FundPayload });
      })
      .catch(() => {
        if (active) {
          setState({
            status: "error",
            message: "Could not load this link. Check your connection.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [code]);

  const data = state.status === "ok" && state.data.kind !== "emergencyFund" ? state.data : null;

  const weightUnit: WeightUnit =
    data && isWeightUnit(data.weightUnit) ? data.weightUnit : DEFAULT_UNITS.weight;
  const volumeUnit: VolumeUnit =
    data && isVolumeUnit(data.volumeUnit) ? data.volumeUnit : DEFAULT_UNITS.volume;
  const ideals: Ideals = data?.ideals ?? EMPTY_IDEALS;

  const rows = useMemo(() => {
    if (!data) return [];
    return [...data.dailies].sort((a, b) => b.date.localeCompare(a.date));
  }, [data]);

  const stats = useMemo(() => {
    if (!data) return null;
    const withWeight = [...data.dailies]
      .filter((d) => d.weight != null)
      .sort((a, b) => b.date.localeCompare(a.date));
    const withBp = data.dailies.filter(
      (d) => d.systolic != null && d.diastolic != null,
    );
    const withWater = data.dailies.filter((d) => d.water != null);
    const withIntake = data.dailies.filter((d) => d.intakeCount > 0);
    return {
      latestWeight: withWeight.length > 0 ? withWeight[0].weight : null,
      avgSystolic: average(withBp.map((d) => d.systolic as number)),
      avgDiastolic: average(withBp.map((d) => d.diastolic as number)),
      avgWater: average(withWater.map((d) => d.water as number)),
      avgCalories: average(withIntake.map((d) => d.calories)),
      avgSodium: average(withIntake.map((d) => d.sodium)),
    };
  }, [data]);

  if (state.status === "loading") {
    return (
      <Flex align="center" justify="center" style={{ minHeight: "100dvh" }}>
        <Spin size="large" />
      </Flex>
    );
  }

  if (state.status === "error") {
    return (
      <Flex
        align="center"
        justify="center"
        style={{ minHeight: "100dvh", padding: 24 }}
      >
        <Result
          status="warning"
          title="This link isn't available"
          subTitle={state.message}
        />
      </Flex>
    );
  }

  if (state.data.kind === "emergencyFund") {
    const shared = state.data;
    return (
      <>
        <SharedHeader expiresAt={shared.link.expiresAt} />
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 20px 40px" }}>
          <PageHeading
            title={`${shared.ownerName}'s emergency fund`}
            subtitle={`How many months ${shared.ownerName}'s savings would cover at their usual spending · As of ${dayjs(shared.asOf).format("MMM D, YYYY h:mm A")}${
              shared.link.remainingUses != null
                ? ` · ${shared.link.remainingUses} view${shared.link.remainingUses === 1 ? "" : "s"} left`
                : ""
            }`}
          />
          {shared.fund ? (
            <>
              <EmergencyFundCard fund={shared.fund} ownerName={shared.ownerName} />
              <FundDetails fund={shared.fund} today={shared.today} isDark={isDark} />
            </>
          ) : (
            <Card>
              <Typography.Text type="secondary">
                {shared.ownerName} hasn&apos;t added any accounts that count toward their emergency fund yet.
              </Typography.Text>
            </Card>
          )}
          <Typography.Paragraph type="secondary" style={{ textAlign: "center", fontSize: 12, marginTop: 32 }}>
            <Link href="/">Life Tracker</Link> — track your own health and money, free.
          </Typography.Paragraph>
        </div>
      </>
    );
  }

  const weightTip = idealTipProps(
    "Weight",
    evaluateIdeal(stats?.latestWeight ?? null, ideals.weight),
    convertRange(ideals.weight, (v) => fromKg(v, weightUnit)),
    weightSuffix(weightUnit),
  );
  const sysTip = idealTipProps(
    "Systolic",
    evaluateIdeal(stats?.avgSystolic ?? null, ideals.systolic),
    ideals.systolic,
    "mmHg",
  );
  const diaTip = idealTipProps(
    "Diastolic",
    evaluateIdeal(stats?.avgDiastolic ?? null, ideals.diastolic),
    ideals.diastolic,
    "mmHg",
  );
  const waterTip = idealTipProps(
    "Water",
    evaluateIdeal(stats?.avgWater ?? null, ideals.water),
    convertRange(ideals.water, (v) => fromMl(v, volumeUnit)),
    volumeSuffix(volumeUnit),
  );
  const caloriesTip = idealTipProps(
    "Calories",
    evaluateIdeal(stats?.avgCalories ?? null, ideals.calories),
    ideals.calories,
    "kcal",
  );
  const sodiumTip = idealTipProps(
    "Sodium",
    evaluateIdeal(stats?.avgSodium ?? null, ideals.sodium),
    ideals.sodium,
    "mg",
  );

  const ascending = [...rows].reverse();

  const weightPoints: ChartPoint[] = ascending
    .filter((row) => row.weight != null)
    .map((row) => ({
      date: row.date,
      value: fromKg(row.weight as number, weightUnit),
      series: "Weight",
    }));
  const waterPoints: ChartPoint[] = ascending
    .filter((row) => row.water != null)
    .map((row) => ({
      date: row.date,
      value: fromMl(row.water as number, volumeUnit),
      series: "Water",
    }));
  const bpRows = ascending.filter(
    (row) => row.systolic != null && row.diastolic != null,
  );
  const bpPoints: ChartPoint[] = [
    ...bpRows.map((row) => ({
      date: row.date,
      value: row.systolic as number,
      series: "Systolic",
    })),
    ...bpRows.map((row) => ({
      date: row.date,
      value: row.diastolic as number,
      series: "Diastolic",
    })),
  ];

  const weightGuides = buildGuides(
    convertRange(ideals.weight, (v) => fromKg(v, weightUnit)),
    "",
  );
  const waterGuides = buildGuides(
    convertRange(ideals.water, (v) => fromMl(v, volumeUnit)),
    "",
  );
  const bpGuides = [
    ...buildGuides(ideals.systolic, "sys "),
    ...buildGuides(ideals.diastolic, "dia "),
  ];

  const columns: TableProps<DailyRow>["columns"] = [
    {
      title: "Date",
      dataIndex: "date",
      width: 130,
      render: (value: string) => dayjs(value).format("MMM D, YYYY"),
    },
    {
      title: "Weight",
      dataIndex: "weight",
      render: (value: number | null) => {
        if (value == null) return "—";
        const tip = idealTipProps(
          "Weight",
          evaluateIdeal(value, ideals.weight),
          convertRange(ideals.weight, (v) => fromKg(v, weightUnit)),
          weightSuffix(weightUnit),
        );
        return (
          <TipValue
            text={formatWeight(value, weightUnit)}
            isAbove={tip.isAbove}
            isBelow={tip.isBelow}
            message={tip.message}
          />
        );
      },
    },
    {
      title: "Blood pressure",
      key: "bp",
      render: (_value, row) => {
        if (row.systolic == null || row.diastolic == null) return "—";
        const sysTip = idealTipProps(
          "Systolic",
          evaluateIdeal(row.systolic, ideals.systolic),
          ideals.systolic,
          "mmHg",
        );
        const diaTip = idealTipProps(
          "Diastolic",
          evaluateIdeal(row.diastolic, ideals.diastolic),
          ideals.diastolic,
          "mmHg",
        );
        return (
          <>
            <TipValue
              text={`${row.systolic}`}
              isAbove={sysTip.isAbove}
              isBelow={sysTip.isBelow}
              message={sysTip.message}
            />
            /
            <TipValue
              text={`${row.diastolic}`}
              isAbove={diaTip.isAbove}
              isBelow={diaTip.isBelow}
              message={diaTip.message}
            />{" "}
            mmHg
          </>
        );
      },
    },
    {
      title: "Water",
      dataIndex: "water",
      render: (value: number | null) => {
        if (value == null) return "—";
        const tip = idealTipProps(
          "Water",
          evaluateIdeal(value, ideals.water),
          convertRange(ideals.water, (v) => fromMl(v, volumeUnit)),
          volumeSuffix(volumeUnit),
        );
        return (
          <TipValue
            text={formatVolume(value, volumeUnit)}
            isAbove={tip.isAbove}
            isBelow={tip.isBelow}
            message={tip.message}
          />
        );
      },
    },
    {
      title: "Calories",
      key: "calories",
      render: (_value, row) => {
        if (row.intakeCount === 0) return "—";
        const tip = idealTipProps(
          "Calories",
          evaluateIdeal(row.calories, ideals.calories),
          ideals.calories,
          "kcal",
        );
        return (
          <>
            <TipValue
              text={`${row.calories}`}
              isAbove={tip.isAbove}
              isBelow={tip.isBelow}
              message={tip.message}
            />{" "}
            kcal
          </>
        );
      },
    },
    {
      title: "Sodium",
      key: "sodium",
      render: (_value, row) => {
        if (row.intakeCount === 0) return "—";
        const tip = idealTipProps(
          "Sodium",
          evaluateIdeal(row.sodium, ideals.sodium),
          ideals.sodium,
          "mg",
        );
        return (
          <>
            <TipValue
              text={`${row.sodium}`}
              isAbove={tip.isAbove}
              isBelow={tip.isBelow}
              message={tip.message}
            />{" "}
            mg
          </>
        );
      },
    },
  ];

  return (
    <>
      <SharedHeader expiresAt={state.data.link.expiresAt} />

    <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 20px 40px" }}>
      <PageHeading
        title={`${state.data.ownerName}'s last 7 days`}
        subtitle={`${state.data.count} day${state.data.count === 1 ? "" : "s"} with data${
          state.data.link.remainingUses != null
            ? ` · ${state.data.link.remainingUses} view${
                state.data.link.remainingUses === 1 ? "" : "s"
              } left`
            : ""
        }`}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        <StatCard
          label="Latest weight"
          value={
            stats?.latestWeight != null ? (
              <TipValue
                text={formatWeight(stats.latestWeight, weightUnit)}
                isAbove={weightTip.isAbove}
                isBelow={weightTip.isBelow}
                message={weightTip.message}
              />
            ) : (
              "—"
            )
          }
        />
        <StatCard
          label="Avg blood pressure"
          value={
            stats?.avgSystolic != null && stats?.avgDiastolic != null ? (
              <>
                <TipValue
                  text={`${Math.round(stats.avgSystolic)}`}
                  isAbove={sysTip.isAbove}
                  isBelow={sysTip.isBelow}
                  message={sysTip.message}
                />
                /
                <TipValue
                  text={`${Math.round(stats.avgDiastolic)}`}
                  isAbove={diaTip.isAbove}
                  isBelow={diaTip.isBelow}
                  message={diaTip.message}
                />{" "}
                mmHg
              </>
            ) : (
              "—"
            )
          }
        />
        <StatCard
          label="Avg water"
          value={
            stats?.avgWater != null ? (
              <TipValue
                text={formatVolume(stats.avgWater, volumeUnit)}
                isAbove={waterTip.isAbove}
                isBelow={waterTip.isBelow}
                message={waterTip.message}
              />
            ) : (
              "—"
            )
          }
        />
        <StatCard
          label="Avg calories"
          value={
            stats?.avgCalories != null ? (
              <>
                <TipValue
                  text={`${Math.round(stats.avgCalories)}`}
                  isAbove={caloriesTip.isAbove}
                  isBelow={caloriesTip.isBelow}
                  message={caloriesTip.message}
                />{" "}
                kcal
              </>
            ) : (
              "—"
            )
          }
        />
        <StatCard
          label="Avg sodium"
          value={
            stats?.avgSodium != null ? (
              <>
                <TipValue
                  text={`${Math.round(stats.avgSodium)}`}
                  isAbove={sodiumTip.isAbove}
                  isBelow={sodiumTip.isBelow}
                  message={sodiumTip.message}
                />{" "}
                mg
              </>
            ) : (
              "—"
            )
          }
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        <ChartCard
          title="Weight"
          points={weightPoints}
          guides={weightGuides}
          colorRange={[accentColor("weight", isDark)]}
          legend={false}
          isDark={isDark}
        />
        <ChartCard
          title="Water"
          points={waterPoints}
          guides={waterGuides}
          colorRange={[accentColor("water", isDark)]}
          legend={false}
          isDark={isDark}
        />
        <ChartCard
          title="Blood pressure"
          points={bpPoints}
          guides={bpGuides}
          colorRange={[accentColor("bp", isDark), accentColor("bpLow", isDark)]}
          legend={bpPoints.length > 0}
          isDark={isDark}
        />
      </div>

      <Card
        size="small"
        styles={{ body: { padding: 0 } }}
        style={{ overflow: "hidden" }}
      >
        <Table<DailyRow>
          className="flush-table no-last-row-border"
          rowKey="date"
          size="small"
          dataSource={rows}
          columns={columns}
          pagination={false}
          scroll={{ x: 760 }}
          locale={{ emptyText: "No data in this link yet." }}
        />
      </Card>

      <Typography.Paragraph
        type="secondary"
        style={{ textAlign: "center", fontSize: 12, marginTop: 32 }}
      >
        <Link href="/">Life Tracker</Link> — track your own health, free.
      </Typography.Paragraph>
    </div>
    </>
  );
}
