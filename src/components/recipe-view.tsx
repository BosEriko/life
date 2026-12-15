"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Alert, App, Button, Card, Checkbox, Flex, Grid, InputNumber, Segmented, Skeleton, Tag, Typography, theme } from "antd";
import { ArrowLeftOutlined, ClockCircleOutlined, DollarOutlined, EditOutlined, ExperimentOutlined, FileTextOutlined, FireOutlined, HeartFilled, HeartOutlined, InfoCircleOutlined, OrderedListOutlined, PieChartOutlined, SafetyCertificateOutlined, ShoppingOutlined, TeamOutlined, ToolOutlined } from "@ant-design/icons";
import { useAuth } from "@/components/auth-provider";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { IntakeModal } from "@/components/intake-modal";
import { PageHeading } from "@/components/page-heading";
import { hasAbout, IconTitle, RecipeAbout, RecipeNutrition, SECTION_SCROLL_MARGIN } from "@/components/recipe-extras";
import { RecipeModal } from "@/components/recipe-modal";
import { useRecipes } from "@/components/recipes-provider";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useOnline } from "@/components/use-online";
import { measuredIngredient, scaleIngredient, withoutNumbers, type OwnRecipe, type RecipeDetails as Details, type SavedRecipe } from "@/lib/recipes";
import { fetchRecipeDetails } from "@/models/recipe-feed";
import { deleteRecipe } from "@/models/users/recipes";

type LogEntry = { name: string; calories: number | null; sodium: number | null };

function TickList({ items }: { items: string[] }) {
  const [ticked, setTicked] = useState<number[]>([]);
  return (
    <Flex vertical gap={14}>
      {items.map((item, index) => {
        const done = ticked.includes(index);
        return (
          <Checkbox key={index} checked={done} styles={{ icon: { alignSelf: "flex-start", marginTop: 3 } }} onChange={() => setTicked(done ? ticked.filter((value) => value !== index) : [...ticked, index])}>
            <Typography.Text delete={done} type={done ? "secondary" : undefined} style={{ overflowWrap: "anywhere" }}>{item}</Typography.Text>
          </Checkbox>
        );
      })}
      {ticked.length > 0 && <Flex align="center" justify="space-between" gap={8}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{ticked.length} of {items.length} done</Typography.Text>
        <Button type="link" size="small" onClick={() => setTicked([])}>Clear</Button>
      </Flex>}
    </Flex>
  );
}

function RecipeStats({ recipe }: { recipe: Pick<Details, "minutes" | "servings" | "calories" | "sodium" | "extra"> }) {
  const { token } = theme.useToken();
  const health = recipe.extra?.healthScore ?? null;
  const cost = recipe.extra?.costPerServing ?? null;
  const stats = [
    { Icon: ClockCircleOutlined, label: "Time", value: recipe.minutes != null && `${recipe.minutes} min` },
    { Icon: TeamOutlined, label: "Servings", value: recipe.servings != null && String(recipe.servings) },
    { Icon: FireOutlined, label: "Calories each", value: recipe.calories != null && `${recipe.calories.toLocaleString()} kcal` },
    { Icon: ExperimentOutlined, label: "Sodium each", value: recipe.sodium != null && `${recipe.sodium.toLocaleString()} mg` },
    { Icon: SafetyCertificateOutlined, label: "Health score", value: health !== null && `${health} / 100` },
    { Icon: DollarOutlined, label: "Cost each", value: cost !== null && `US$${cost.toFixed(2)}` },
  ].filter((stat) => stat.value);
  if (stats.length === 0) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginBottom: 16 }}>
      {stats.map(({ Icon: StatIcon, label, value }) => (
        <Flex key={label} align="center" gap={10} style={{ minWidth: 0, padding: "10px 12px", borderRadius: token.borderRadius, background: token.colorBgContainer, border: `1px solid ${token.colorBorderSecondary}` }}>
          <StatIcon aria-hidden style={{ fontSize: 20, color: token.colorPrimary }} />
          <div style={{ minWidth: 0 }}>
            <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{label}</Typography.Text>
            <Typography.Text strong>{value}</Typography.Text>
          </div>
        </Flex>
      ))}
    </div>
  );
}

const SECTIONS = {
  ingredients: { label: "Ingredients", Icon: ShoppingOutlined },
  steps: { label: "Steps", Icon: OrderedListOutlined },
  nutrition: { label: "Nutrition", Icon: PieChartOutlined },
  about: { label: "About", Icon: InfoCircleOutlined },
};

type Section = keyof typeof SECTIONS;

function SectionNav({ sections }: { sections: Section[] }) {
  const { token } = theme.useToken();
  function jump(section: Section) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(`recipe-${section}`)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  return (
    <nav aria-label="Recipe sections" style={{ position: "sticky", top: 0, zIndex: 10, marginBottom: 16, padding: "8px 0", background: token.colorBgLayout }}>
      <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
        {sections.map((section) => {
          const { label, Icon: SectionIcon } = SECTIONS[section];
          return <Button key={section} icon={<SectionIcon />} onClick={() => jump(section)} style={{ flexShrink: 0 }}>{label}</Button>;
        })}
      </div>
    </nav>
  );
}

function LogButton({ recipe, onLog }: { recipe: Pick<Details, "title" | "calories" | "sodium">; onLog: (entry: LogEntry) => void }) {
  return <Button type="primary" icon={<Icon name="intake" style={{ marginRight: 0, opacity: 1, color: "inherit" }} />} onClick={() => onLog({ name: recipe.title, calories: recipe.calories, sodium: recipe.sodium })}>Log to Health</Button>;
}

function RecipeBody({ recipe, note }: { recipe: Pick<Details, "servings" | "ingredients" | "steps" | "sourceUrl" | "extra">; note?: string }) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const [servings, setServings] = useState(recipe.servings);
  const [units, setUnits] = useState<"written" | "metric" | "us">("written");
  const measured = recipe.extra?.ingredientItems ?? [];
  const equipment = recipe.extra?.equipment ?? [];
  const factor = recipe.servings && servings ? servings / recipe.servings : 1;
  const card = { minWidth: 0, boxShadow: token.boxShadowTertiary };
  return (
    <div style={{ display: "grid", gridTemplateColumns: screens.md === true ? "minmax(0, 2fr) minmax(0, 3fr)" : "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
      <Card id="recipe-ingredients" title={<IconTitle icon={<ShoppingOutlined />}>Ingredients</IconTitle>} style={{ ...card, scrollMarginTop: SECTION_SCROLL_MARGIN }} extra={recipe.servings != null && <Flex align="center" gap={8}>
        <Typography.Text type="secondary">Servings</Typography.Text>
        <InputNumber aria-label="Servings to make" size="small" min={1} max={100} precision={0} value={servings} onChange={(value) => setServings(value ?? recipe.servings)} style={{ width: 72 }} />
      </Flex>}>
        {measured.length > 0 && <Segmented block size="small" aria-label="Ingredient units" value={units} onChange={(value) => setUnits(value as typeof units)} options={[{ value: "written", label: "As written" }, { value: "metric", label: "Metric" }, { value: "us", label: "US" }]} style={{ marginBottom: 16 }} />}
        <TickList items={units === "written" || measured.length === 0 ? withoutNumbers(recipe.ingredients).map((line) => scaleIngredient(line, factor)) : measured.map((item) => measuredIngredient(item, units, factor))} />
        {factor !== 1 && recipe.steps.length > 0 && <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 12 }}>Amounts and times written in the steps are for {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"}.</Typography.Text>}
      </Card>
      <Flex vertical gap={16} style={{ minWidth: 0 }}>
        {equipment.length > 0 && <Card title={<IconTitle icon={<ToolOutlined />}>Equipment</IconTitle>} style={card}><Flex gap={6} wrap>{equipment.map((item) => <Tag key={item} style={{ marginInlineEnd: 0 }}>{item}</Tag>)}</Flex></Card>}
        <Card id="recipe-steps" title={<IconTitle icon={<OrderedListOutlined />}>Steps</IconTitle>} style={{ ...card, scrollMarginTop: SECTION_SCROLL_MARGIN }}>
          {recipe.steps.length > 0 ? <TickList items={withoutNumbers(recipe.steps)} /> : <Typography.Text type="secondary">{recipe.sourceUrl ? <>The steps are on the <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">original site</a>.</> : "No steps added."}</Typography.Text>}
        </Card>
        {note && <Card title={<IconTitle icon={<FileTextOutlined />}>Note</IconTitle>} style={card}><Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note}</Typography.Paragraph></Card>}
      </Flex>
    </div>
  );
}

function BackLink() {
  return <Link href="/food/dashboard" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 16 }}><ArrowLeftOutlined />All recipes</Link>;
}

function MissingRecipe() {
  return <Card><EmptyState title="Recipe not found" description="It may have been deleted, or it belongs to another account." /></Card>;
}

function OwnRecipeView({ recipe, onLog }: { recipe: OwnRecipe; onLog: (entry: LogEntry) => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  function remove() {
    if (!user) return;
    void deleteRecipe(user.uid, recipe.id).catch(() => message.error("Could not delete the recipe."));
    message.success(navigator.onLine ? "Recipe deleted." : "Deleted offline. It will sync when you reconnect.");
    router.replace("/food/dashboard");
  }

  return (
    <>
      <PageHeading title={<span style={{ overflowWrap: "anywhere" }}>{recipe.title}</span>} extra={<>
        <ConfirmDeleteButton ariaLabel="Delete recipe" tooltip="Delete recipe" hint="Tap again to delete this recipe" onConfirm={remove} />
        <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit</Button>
        <LogButton recipe={recipe} onLog={onLog} />
      </>} />
      <RecipeStats recipe={recipe} />
      <SectionNav sections={["ingredients", "steps"]} />
      <RecipeBody key={`${recipe.servings}:${recipe.ingredients.join("|")}:${recipe.steps.join("|")}`} recipe={{ ...recipe, sourceUrl: null }} note={recipe.note} />
      {editing && <RecipeModal initial={recipe} onClose={() => setEditing(false)} />}
    </>
  );
}

function ProviderRecipeView({ recipeId, onLog }: { recipeId: number; onLog: (entry: LogEntry) => void }) {
  const { user } = useAuth();
  const { token } = theme.useToken();
  const online = useOnline();
  const { recipes, savedIds, toggleSave } = useRecipes();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; details: Details | null; missing: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchRecipeDetails(user, recipeId)
      .then((details) => { if (active) setResult({ attempt, details, missing: !details }); })
      .catch(() => { if (active) setResult({ attempt, details: null, missing: false }); });
    return () => { active = false; };
  }, [user, recipeId, attempt]);

  const current = result?.attempt === attempt ? result : null;
  const details = current?.details ?? null;
  const known = recipes.find((recipe): recipe is SavedRecipe => recipe.kind === "saved" && recipe.recipeId === recipeId);
  const title = details?.title ?? known?.title;
  const image = details?.image ?? known?.image ?? null;
  const saved = savedIds.has(recipeId);

  if (current?.missing && !known) return <MissingRecipe />;

  return (
    <>
      <PageHeading title={<span style={{ overflowWrap: "anywhere" }}>{title ?? "Recipe"}</span>} extra={title ? <>
        <Button icon={saved ? <HeartFilled style={{ color: token.colorError }} /> : <HeartOutlined />} aria-pressed={saved} onClick={() => toggleSave({ recipeId, title, image })}>{saved ? "Saved" : "Save"}</Button>
        {details && <LogButton recipe={details} onLog={onLog} />}
      </> : undefined} />
      {image && <div style={{ position: "relative", height: "clamp(200px, 40vw, 360px)", marginBottom: 16, borderRadius: token.borderRadiusLG, overflow: "hidden", background: token.colorFillSecondary }}>
        <Image src={image} alt="" fill unoptimized loading="eager" style={{ objectFit: "cover" }} />
      </div>}
      {!current ? <Card><Skeleton active paragraph={{ rows: 6 }} /></Card> : !details ? (
        <Alert type="warning" showIcon title={online ? "Could not load this recipe." : "You're offline. Connect to see the ingredients and steps."} action={<Button size="small" onClick={() => setAttempt(attempt + 1)}>Retry</Button>} />
      ) : <>
        <RecipeStats recipe={details} />
        <SectionNav sections={["ingredients", "steps", ...(details.extra?.nutrients.length ? ["nutrition" as const] : []), ...(details.extra && hasAbout(details.extra) ? ["about" as const] : [])]} />
        <RecipeBody recipe={details} />
        {details.extra && <RecipeNutrition extra={details.extra} />}
        {details.extra && <RecipeAbout extra={details.extra} />}
      </>}
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "16px 0 0", overflowWrap: "anywhere" }}>
        {details && (details.sourceUrl || details.sourceName) && <>Recipe from {details.sourceUrl ? <a href={details.sourceUrl} target="_blank" rel="noopener noreferrer">{details.sourceName ?? "the original site"}</a> : details.sourceName}. </>}
        {details?.extra?.license && `License: ${details.extra.license}. `}
        <SpoonacularCredit />
        {details && ". Nutrition is an estimate. Check the ingredients yourself if you have allergies."}
      </Typography.Paragraph>
    </>
  );
}

export function RecipeView() {
  const id = decodeURIComponent(usePathname().split("/")[3] ?? "");
  const { recipes, ready, error } = useRecipes();
  const [logging, setLogging] = useState<LogEntry | null>(null);
  const own = recipes.find((recipe): recipe is OwnRecipe => recipe.kind === "own" && recipe.id === id);

  return (
    <>
      <BackLink />
      {/^[1-9]\d*$/.test(id) ? <ProviderRecipeView key={id} recipeId={Number(id)} onLog={setLogging} />
        : own ? <OwnRecipeView key={id} recipe={own} onLog={setLogging} />
        : error ? <Alert type="error" showIcon title="Could not load your recipes." />
        : !ready ? <Card><Skeleton active paragraph={{ rows: 6 }} /></Card>
        : <MissingRecipe />}
      {logging && <IntakeModal open initial={{ ...logging, category: "Meal", amount: "1 serving" }} onClose={() => setLogging(null)} />}
    </>
  );
}
