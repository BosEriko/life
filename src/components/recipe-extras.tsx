"use client";

import type { ReactNode } from "react";
import { InfoCircleOutlined, PieChartOutlined, SmileOutlined, StarOutlined } from "@ant-design/icons";
import { Card, Collapse, Descriptions, Flex, Progress, Table, Tag, Typography, theme } from "antd";
import type { Nutrient, RecipeExtra } from "@/lib/recipes";

const HEADLINE = ["Calories", "Protein", "Carbohydrates", "Fat", "Fiber", "Sugar", "Sodium"];
const INGREDIENT_COLUMNS = ["Calories", "Protein", "Carbohydrates", "Fat"];

function quantity({ amount, unit }: { amount: number; unit: string }) {
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: amount >= 10 ? 0 : 2 })}${unit ? ` ${unit}` : ""}`;
}

function NutrientList({ items }: { items: Nutrient[] }) {
  const { token } = theme.useToken();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))", columnGap: 24 }}>
      {items.map((item) => (
        <Flex key={item.name} justify="space-between" gap={12} style={{ padding: "6px 0", borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
          <Typography.Text style={{ minWidth: 0, overflowWrap: "anywhere" }}>{item.name}</Typography.Text>
          <Typography.Text type="secondary" style={{ flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>{quantity(item)}{item.percent !== null && ` · ${Math.round(item.percent)}%`}</Typography.Text>
        </Flex>
      ))}
    </div>
  );
}

export const SECTION_SCROLL_MARGIN = 60;

export function IconTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  const { token } = theme.useToken();
  return <Flex align="center" gap={8}><span aria-hidden style={{ color: token.colorPrimary }}>{icon}</span>{children}</Flex>;
}

function aboutOf(extra: RecipeExtra) {
  const tags = [...new Set([...extra.tags, ...extra.cuisines, ...extra.dishTypes, ...extra.occasions])];
  const facts = ([
    ["Prep", extra.prepMinutes !== null && `${extra.prepMinutes} min`],
    ["Cooking", extra.cookMinutes !== null && `${extra.cookMinutes} min`],
    ["Spoonacular score", extra.score !== null && `${extra.score} / 100`],
    ["Likes", extra.likes !== null && extra.likes.toLocaleString()],
    ["Smart points", extra.smartPoints !== null && extra.smartPoints],
  ] as [string, ReactNode][]).filter((fact) => fact[1] !== false);
  return { tags, facts };
}

export function hasAbout(extra: RecipeExtra) {
  const { tags, facts } = aboutOf(extra);
  return !!extra.summary || tags.length > 0 || facts.length > 0;
}

export function RecipeAbout({ extra }: { extra: RecipeExtra }) {
  const { token } = theme.useToken();
  const { tags, facts } = aboutOf(extra);
  if (!hasAbout(extra)) return null;
  return (
    <Card id="recipe-about" title={<IconTitle icon={<InfoCircleOutlined />}>About</IconTitle>} style={{ marginTop: 16, scrollMarginTop: SECTION_SCROLL_MARGIN, boxShadow: token.boxShadowTertiary }}>
      <Flex vertical gap={16}>
        {extra.summary && <Typography.Paragraph ellipsis={{ rows: 3, expandable: "collapsible", symbol: (expanded) => (expanded ? "Show less" : "Show more") }} style={{ margin: 0 }}>{extra.summary}</Typography.Paragraph>}
        {tags.length > 0 && <Flex gap={6} wrap>{tags.map((tag) => <Tag key={tag} style={{ marginInlineEnd: 0 }}>{tag}</Tag>)}</Flex>}
        {facts.length > 0 && <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3, lg: 4 }} items={facts.map(([label, children]) => ({ key: label, label, children }))} />}
      </Flex>
    </Card>
  );
}

export function RecipeNutrition({ extra }: { extra: RecipeExtra }) {
  const { token } = theme.useToken();
  const card = { minWidth: 0, boxShadow: token.boxShadowTertiary };
  const headline = HEADLINE.flatMap((name) => extra.nutrients.filter((item) => item.name === name));
  const rows = extra.ingredientNutrition.map((item, index) => ({ key: index, ...item }));
  const sections = [
    { key: "nutrients", label: `All nutrients (${extra.nutrients.length})`, show: extra.nutrients.length > 0, children: <NutrientList items={extra.nutrients} /> },
    { key: "ingredients", label: "By ingredient", show: rows.length > 0, children: <Table size="small" pagination={false} scroll={{ x: 520 }} dataSource={rows} columns={[
      { title: "Ingredient", dataIndex: "name" },
      ...INGREDIENT_COLUMNS.map((name) => ({ title: name, key: name, align: "right" as const, render: (_: unknown, row: (typeof rows)[number]) => { const found = row.nutrients.find((item) => item.name === name); return found ? quantity(found) : "–"; } })),
    ]} expandable={{ expandedRowRender: (row) => <NutrientList items={row.nutrients} />, rowExpandable: (row) => row.nutrients.length > 0 }} /> },
    { key: "properties", label: "Glycemic index and other scores", show: extra.properties.length > 0, children: <NutrientList items={extra.properties} /> },
    { key: "flavonoids", label: `Flavonoids (${extra.flavonoids.length})`, show: extra.flavonoids.length > 0, children: <NutrientList items={extra.flavonoids} /> },
  ].flatMap(({ show, ...section }) => (show ? [section] : []));

  return (
    <Flex vertical gap={16} style={{ marginTop: 16 }}>
      {extra.nutrients.length > 0 && <Card id="recipe-nutrition" title={<IconTitle icon={<PieChartOutlined />}>Nutrition per serving</IconTitle>} style={{ ...card, scrollMarginTop: SECTION_SCROLL_MARGIN }} extra={extra.servingWeight && <Typography.Text type="secondary">{quantity(extra.servingWeight)}</Typography.Text>}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 16, marginBottom: 16 }}>
          {headline.map((item) => <div key={item.name}>
            <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{item.name}</Typography.Text>
            <Typography.Text strong style={{ fontSize: 18, fontVariantNumeric: "tabular-nums" }}>{quantity(item)}</Typography.Text>
            {item.percent !== null && <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{Math.round(item.percent)}% of daily needs</Typography.Text>}
          </div>)}
        </div>
        {extra.breakdown && <Typography.Paragraph type="secondary">Calories come from {Math.round(extra.breakdown.carbs)}% carbs, {Math.round(extra.breakdown.fat)}% fat and {Math.round(extra.breakdown.protein)}% protein.</Typography.Paragraph>}
        <Collapse size="small" items={sections} />
        <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 12 }}>Percentages are the share of a typical day&apos;s needs.</Typography.Text>
      </Card>}
      {(extra.taste || extra.wine) && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16, alignItems: "start" }}>
        {extra.taste && <Card title={<IconTitle icon={<SmileOutlined />}>Taste</IconTitle>} style={card}>
          {extra.taste.map((item) => <div key={item.name}>
            <Flex justify="space-between"><Typography.Text>{item.name}</Typography.Text><Typography.Text type="secondary">{item.amount}</Typography.Text></Flex>
            <Progress aria-label={item.name} percent={item.amount} showInfo={false} size="small" strokeColor={token.colorPrimary} />
          </div>)}
        </Card>}
        {extra.wine && <Card title={<IconTitle icon={<StarOutlined />}>Wine pairing</IconTitle>} style={card}>
          {extra.wine.wines.length > 0 && <Flex gap={6} wrap style={{ marginBottom: extra.wine.text ? 12 : 0 }}>{extra.wine.wines.map((wine) => <Tag key={wine} style={{ marginInlineEnd: 0 }}>{wine}</Tag>)}</Flex>}
          {extra.wine.text && <Typography.Text>{extra.wine.text}</Typography.Text>}
        </Card>}
      </div>}
    </Flex>
  );
}
