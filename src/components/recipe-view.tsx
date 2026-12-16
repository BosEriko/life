"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Alert, App, Button, Card, Checkbox, Flex, Grid, InputNumber, Segmented, Skeleton, Tag, Typography, theme } from "antd";
import { ClockCircleOutlined, DollarOutlined, EditOutlined, ExperimentOutlined, FileTextOutlined, FireOutlined, InfoCircleOutlined, OrderedListOutlined, PieChartOutlined, SafetyCertificateOutlined, ShoppingOutlined, TeamOutlined, ToolOutlined } from "@ant-design/icons";
import { useAuth } from "@/components/auth-provider";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EmptyState } from "@/components/empty-state";
import { IntakeModal } from "@/components/intake-modal";
import { PageHeading } from "@/components/page-heading";
import { hasAbout, IconTitle, RecipeAbout, RecipeNutrition, recipeTags } from "@/components/recipe-extras";
import { AddRecipeButton } from "@/components/recipe-add-button";
import { RecipeModal } from "@/components/recipe-modal";
import { ShareOwnRecipeButton, ShareRecipeButton } from "@/components/recipe-share-button";
import { useRecipes, useRecordSeen } from "@/components/recipes-provider";
import { SubmenuTabs } from "@/components/submenu-tabs";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useOnline } from "@/components/use-online";
import { previewImage } from "@/lib/recipe-share";
import { measuredIngredient, readRecipePath, RECIPE_TABS, recipeHref, scaleIngredient, withoutNumbers, type OwnRecipe, type RecipeDetails as Details, type RecipeTab, type SharedRecipe, type SavedRecipe } from "@/lib/recipes";
import { fetchRecipeDetails, fetchSharedRecipe } from "@/models/recipe-feed";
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

type StatsRecipe = Pick<Details, "minutes" | "servings" | "calories" | "sodium" | "extra">;

function RecipeStats({ recipe, onImage = false }: { recipe: StatsRecipe; onImage?: boolean }) {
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
  if (onImage) return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "clamp(16px, 2vw, 24px) clamp(12px, 2vw, 32px)", maxWidth: 520 }}>
      {stats.map(({ label, value }) => (
        <div key={label} style={{ minWidth: 0, color: "#fff" }}>
          <div style={{ fontSize: 12, opacity: 0.8 }}>{label}</div>
          <div style={{ marginTop: 2, fontSize: 17, fontWeight: 700 }}>{value}</div>
        </div>
      ))}
    </div>
  );
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(104px, 1fr))", gap: 8, marginBottom: 16 }}>
      {stats.map(({ Icon: StatIcon, label, value }) => (
        <Flex key={label} align="center" gap={8} style={{ minWidth: 0, padding: "8px 10px", borderRadius: token.borderRadius, background: token.colorBgContainer, border: `1px solid ${token.colorBorderSecondary}` }}>
          <StatIcon aria-hidden style={{ fontSize: 16, color: token.colorPrimary }} />
          <div style={{ minWidth: 0 }}>
            <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{label}</Typography.Text>
            <Typography.Text strong>{value}</Typography.Text>
          </div>
        </Flex>
      ))}
    </div>
  );
}

function RecipeTags({ tags }: { tags: string[] }) {
  const limit = Grid.useBreakpoint().md === true ? 4 : 2;
  const [all, setAll] = useState(false);
  const shown = all || tags.length <= limit + 1 ? tags : tags.slice(0, limit);
  const chip = { padding: "3px 10px", border: 0, borderRadius: 999, background: "rgba(0, 0, 0, 0.5)", color: "#fff", font: "inherit", fontSize: 12, lineHeight: 1.5 };
  return (
    <Flex gap={8} wrap align="center" style={{ flex: "1 1 240px", minWidth: 0 }}>
      {shown.map((tag) => <span key={tag} style={chip}>{tag}</span>)}
      {shown.length < tags.length && <button type="button" aria-label={`Show ${tags.length - shown.length} more tags`} onClick={() => setAll(true)} style={{ ...chip, cursor: "pointer", fontWeight: 600 }}>+{tags.length - shown.length}</button>}
    </Flex>
  );
}

function RecipeHeader({ title, image, tags = [], stats, actions }: { title: string; image: string | null; tags?: string[]; stats: StatsRecipe | null; actions?: ReactNode }) {
  if (!image) return (
    <>
      <PageHeading title={<span style={{ overflowWrap: "anywhere" }}>{title}</span>} extra={actions} />
      {tags.length > 0 && <Flex gap={6} wrap style={{ marginBottom: 16 }}>{tags.map((tag) => <Tag key={tag} style={{ marginInlineEnd: 0 }}>{tag}</Tag>)}</Flex>}
      {stats && <RecipeStats recipe={stats} />}
    </>
  );
  return <RecipeCover key={image} title={title} image={image} tags={tags} stats={stats} actions={actions} />;
}

function RecipeCover({ title, image, tags, stats, actions }: { title: string; image: string; tags: string[]; stats: StatsRecipe | null; actions?: ReactNode }) {
  const { token } = theme.useToken();
  const wide = Grid.useBreakpoint().md === true;
  const [broken, setBroken] = useState<string[]>([]);
  const src = [previewImage(image).url, image].find((url) => !broken.includes(url));
  const photo = (style: CSSProperties) => src && <Image src={src} alt="" fill unoptimized loading="eager" onError={() => setBroken((urls) => [...urls, src])} style={{ objectFit: "cover", ...style }} />;
  return (
    <div className="page-cover" style={{ ...FULL_WIDTH, position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 340, marginBottom: stats ? 0 : 16, background: "#2b2b2b" }}>
      {photo(wide ? { filter: "blur(32px) brightness(0.5)", transform: "scale(1.2)" } : {})}
      <Flex gap={12} wrap="wrap-reverse" align="flex-end" justify="flex-end" style={{ position: "relative", paddingBlock: wide ? "28px 0" : 16 }}>
        {tags.length > 0 && <RecipeTags tags={tags} />}
        <Flex gap={8} wrap justify="flex-end" data-tour="page-actions">{actions}</Flex>
      </Flex>
      <Flex align="center" gap="clamp(32px, 5vw, 72px)" style={{ ...FULL_WIDTH, position: "relative", paddingTop: wide ? 28 : 128, paddingBottom: wide ? 44 : 28, background: wide ? undefined : "linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.78) 128px)" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Typography.Title level={1} style={{ margin: stats ? `0 0 ${wide ? 28 : 20}px` : 0, color: "#fff", fontSize: "clamp(24px, 3vw, 36px)", fontWeight: 800, lineHeight: 1.2, overflowWrap: "anywhere" }}>{title}</Typography.Title>
          {stats && <RecipeStats recipe={stats} onImage />}
        </div>
        {wide && src && <div style={{ position: "relative", flexShrink: 0, width: "min(420px, 40%)", aspectRatio: "636 / 393", borderRadius: token.borderRadiusLG, overflow: "hidden", boxShadow: "0 8px 28px rgba(0, 0, 0, 0.35)" }}>{photo({})}</div>}
      </Flex>
    </div>
  );
}

const FULL_WIDTH = { marginInline: "calc(50% - 50vw)", paddingInline: "calc(50vw - 50%)" };

const TABS = {
  cook: { label: "Cook", Icon: FireOutlined },
  nutrition: { label: "Nutrition", Icon: PieChartOutlined },
  about: { label: "About", Icon: InfoCircleOutlined },
};

function RecipeTabs({ panels, attached }: { panels: Partial<Record<RecipeTab, ReactNode>>; attached: boolean }) {
  const { token } = theme.useToken();
  const top = useRef<HTMLDivElement>(null);
  const { id, tab } = readRecipePath(usePathname());
  const tabs = RECIPE_TABS.filter((value) => panels[value]);
  const active = tabs.includes(tab) ? tab : "cook";

  function open(event: MouseEvent, href: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (href !== window.location.pathname) window.history.pushState(null, "", href);
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
  }

  return (
    <>
      <div ref={top} />
      <nav aria-label="Recipe sections" style={{ ...FULL_WIDTH, position: "sticky", top: 0, zIndex: 10, marginBottom: 24, background: `color-mix(in srgb, ${token.colorBgContainer} 55%, ${token.colorBgLayout})`, borderTop: attached ? 0 : `1px solid ${token.colorSplit}`, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
        <SubmenuTabs tabs={tabs.map((value) => ({ ...TABS[value], href: recipeHref(id, value) }))} pathname={recipeHref(id, active)} variant="header" onNavigate={open} />
      </nav>
      {tabs.map((value) => <section key={value} aria-label={TABS[value].label} hidden={value !== active}>{panels[value]}</section>)}
    </>
  );
}

function logEntry(recipe: Pick<Details, "title" | "calories" | "sodium">): LogEntry {
  return { name: recipe.title, calories: recipe.calories, sodium: recipe.sodium };
}

function RecipeBody({ recipe, attached = false, nutrition, about }: { attached?: boolean; recipe: Pick<Details, "servings" | "ingredients" | "steps" | "sourceUrl" | "extra">; nutrition?: ReactNode; about?: ReactNode }) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const [servings, setServings] = useState(recipe.servings);
  const [units, setUnits] = useState<"written" | "metric" | "us">("written");
  const measured = recipe.extra?.ingredientItems ?? [];
  const equipment = recipe.extra?.equipment ?? [];
  const factor = recipe.servings && servings ? servings / recipe.servings : 1;
  const card = { minWidth: 0, boxShadow: token.boxShadowTertiary };
  return <RecipeTabs attached={attached} panels={{
    cook: (
      <div style={{ display: "grid", gridTemplateColumns: screens.md === true ? "minmax(0, 2fr) minmax(0, 3fr)" : "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Flex vertical gap={16} style={{ minWidth: 0 }}>
          <Card title={<IconTitle icon={<ShoppingOutlined />}>Ingredients</IconTitle>} style={card} extra={recipe.servings != null && <Flex align="center" gap={8}>
            {screens.md !== true || screens.lg === true ? <Typography.Text type="secondary">Servings</Typography.Text> : null}
            <InputNumber aria-label="Servings to make" size="small" min={1} max={100} precision={0} value={servings} onChange={(value) => setServings(value ?? recipe.servings)} style={{ width: 72 }} />
          </Flex>}>
            {measured.length > 0 && <Segmented block size="small" aria-label="Ingredient units" value={units} onChange={(value) => setUnits(value as typeof units)} options={[{ value: "written", label: "As written" }, { value: "metric", label: "Metric" }, { value: "us", label: "US" }]} style={{ marginBottom: 16 }} />}
            <TickList items={units === "written" || measured.length === 0 ? withoutNumbers(recipe.ingredients).map((line) => scaleIngredient(line, factor)) : measured.map((item) => measuredIngredient(item, units, factor))} />
          </Card>
          {equipment.length > 0 && <Card title={<IconTitle icon={<ToolOutlined />}>Equipment</IconTitle>} style={card}><Flex gap={6} wrap>{equipment.map((item) => <Tag key={item} style={{ marginInlineEnd: 0 }}>{item}</Tag>)}</Flex></Card>}
        </Flex>
        <Card title={<IconTitle icon={<OrderedListOutlined />}>Steps</IconTitle>} style={card}>
          {factor !== 1 && recipe.steps.length > 0 && <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>Amounts and times written here are for {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"}.</Typography.Paragraph>}
          {recipe.steps.length > 0 ? <TickList items={withoutNumbers(recipe.steps)} /> : <Typography.Text type="secondary">{recipe.sourceUrl ? <>The steps are on the <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">original site</a>.</> : "No steps added."}</Typography.Text>}
        </Card>
      </div>
    ),
    nutrition,
    about,
  }} />;
}

function Bone({ width, height, radius = 6 }: { width: CSSProperties["width"]; height: CSSProperties["height"]; radius?: number }) {
  return <Skeleton.Node active style={{ display: "block", width, maxWidth: "100%", minWidth: 0, height, borderRadius: radius }}><span /></Skeleton.Node>;
}

function RecipeSkeleton({ cover = false }: { cover?: boolean }) {
  const { token } = theme.useToken();
  const wide = Grid.useBreakpoint().md === true;
  const stats = Array.from({ length: cover ? 6 : 4 }, (_, index) => index);
  const card = { minWidth: 0, boxShadow: token.boxShadowTertiary };
  return (
    <>
      {cover ? (
        <div className="page-cover" role="status" aria-label="Loading recipe" style={{ ...FULL_WIDTH, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 340, background: token.colorBgContainer, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
          <Flex justify="space-between" gap={12} style={{ paddingBlock: wide ? "28px 0" : 16 }}>
            <Flex gap={8}><Bone width={82} height={24} radius={999} /><Bone width={94} height={24} radius={999} /></Flex>
            <Bone width={94} height={40} radius={token.borderRadius} />
          </Flex>
          <Flex align="center" gap="clamp(32px, 5vw, 72px)" style={{ paddingTop: wide ? 28 : 128, paddingBottom: wide ? 44 : 28 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Flex vertical gap={10} style={{ marginBottom: wide ? 28 : 20 }}><Bone width="85%" height={wide ? 32 : 24} /><Bone width="55%" height={wide ? 32 : 24} /></Flex>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "clamp(16px, 2vw, 24px) clamp(12px, 2vw, 32px)", maxWidth: 520 }}>
                {stats.map((index) => <Flex key={index} vertical gap={8}><Bone width="60%" height={12} /><Bone width="80%" height={20} /></Flex>)}
              </div>
            </div>
            {wide && <div style={{ flexShrink: 0, width: "min(420px, 40%)", aspectRatio: "636 / 393", borderRadius: token.borderRadiusLG, background: token.colorFillSecondary }} />}
          </Flex>
        </div>
      ) : (
        <div role="status" aria-label="Loading recipe">
          <Flex align="center" gap={12} style={{ marginBottom: 24 }}><Bone width={42} height={42} radius={token.borderRadius} /><Bone width={wide ? 280 : 200} height={30} /></Flex>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(104px, 1fr))", gap: 8, marginBottom: 16 }}>{stats.map((index) => <Bone key={index} width="100%" height={58} radius={token.borderRadius} />)}</div>
        </div>
      )}
      <div aria-hidden style={{ ...FULL_WIDTH, marginBottom: 24, borderTop: cover ? 0 : `1px solid ${token.colorSplit}`, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
        <Flex align="center" gap={28} style={{ height: cover ? 42 : 43, paddingInline: 10 }}><Bone width={56} height={14} /><Bone width={76} height={14} /></Flex>
      </div>
      <div aria-hidden style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0, 2fr) minmax(0, 3fr)" : "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card title={<Bone width={120} height={18} />} style={card}><Skeleton active title={false} paragraph={{ rows: 6 }} /></Card>
        <Card title={<Bone width={80} height={18} />} style={card}><Skeleton active title={false} paragraph={{ rows: 8 }} /></Card>
      </div>
    </>
  );
}

function MissingRecipe() {
  return <Card><EmptyState title="Recipe not found" description="It may have been deleted, or its owner stopped sharing it." /></Card>;
}

function RecipeNote({ note }: { note: string }) {
  const { token } = theme.useToken();
  return <Card title={<IconTitle icon={<FileTextOutlined />}>Note</IconTitle>} style={{ boxShadow: token.boxShadowTertiary }}><Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note}</Typography.Paragraph></Card>;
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
      <RecipeHeader title={recipe.title} image={null} stats={recipe} actions={<>
        <ConfirmDeleteButton ariaLabel="Delete recipe" tooltip="Delete recipe" hint="Tap again to delete this recipe" onConfirm={remove} />
        <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit</Button>
        <ShareOwnRecipeButton recipe={recipe} />
        <AddRecipeButton recipe={{ id: recipe.id, title: recipe.title, image: null }} onLog={() => onLog(logEntry(recipe))} />
      </>} />
      <RecipeBody key={`${recipe.servings}:${recipe.ingredients.join("|")}:${recipe.steps.join("|")}`} recipe={{ ...recipe, sourceUrl: null }} about={recipe.note && <RecipeNote note={recipe.note} />} />
      {editing && <RecipeModal initial={recipe} onClose={() => setEditing(false)} />}
    </>
  );
}

function ProviderRecipeView({ recipeId, onLog }: { recipeId: number; onLog: (entry: LogEntry) => void }) {
  const { user } = useAuth();
  const online = useOnline();
  const { recipes, savedIds, toggleSave } = useRecipes();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; details: Details | null; missing: boolean } | null>(null);

  useEffect(() => {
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
  useRecordSeen(String(recipeId), details);

  if (!current) return <RecipeSkeleton cover />;
  if (current.missing && !known) return <MissingRecipe />;

  return (
    <>
      <RecipeHeader title={title ?? "Recipe"} image={image} tags={details?.extra ? recipeTags(details.extra) : []} stats={details} actions={title ? <>
        <ShareRecipeButton id={String(recipeId)} title={title} image={image} />
        {user && <AddRecipeButton recipe={{ id: String(recipeId), title, image }} saved={saved} onToggleSave={() => toggleSave({ recipeId, title, image })} onLog={details ? () => onLog(logEntry(details)) : undefined} />}
      </> : undefined} />
      {!details ? (
        <Alert type="warning" showIcon title={online ? "Could not load this recipe." : "You're offline. Connect to see the ingredients and steps."} action={<Button size="small" onClick={() => setAttempt(attempt + 1)}>Retry</Button>} />
      ) : <RecipeBody recipe={details} attached={!!image} nutrition={details.extra && details.extra.nutrients.length > 0 && <RecipeNutrition extra={details.extra} />} about={details.extra && hasAbout(details.extra) && <RecipeAbout extra={details.extra} />} />}
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "16px 0 0", overflowWrap: "anywhere" }}>
        {details && (details.sourceUrl || details.sourceName) && <>Recipe from {details.sourceUrl ? <a href={details.sourceUrl} target="_blank" rel="noopener noreferrer">{details.sourceName ?? "the original site"}</a> : details.sourceName}. </>}
        {details?.extra?.license && `License: ${details.extra.license}. `}
        <SpoonacularCredit />
        {details && ". Nutrition is an estimate. Check the ingredients yourself if you have allergies."}
      </Typography.Paragraph>
    </>
  );
}

function SharedRecipeView({ id, onLog }: { id: string; onLog: (entry: LogEntry) => void }) {
  const { user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; recipe: SharedRecipe | null; failed: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    fetchSharedRecipe(id)
      .then((recipe) => { if (active) setResult({ attempt, recipe, failed: false }); })
      .catch(() => { if (active) setResult({ attempt, recipe: null, failed: true }); });
    return () => { active = false; };
  }, [id, attempt]);

  useRecordSeen(id, result?.recipe ?? null);

  if (result?.attempt !== attempt) return <RecipeSkeleton />;
  if (result.failed) return <Alert type="warning" showIcon title="Could not load this recipe." action={<Button size="small" onClick={() => setAttempt(attempt + 1)}>Retry</Button>} />;
  const { recipe } = result;
  if (!recipe) return <MissingRecipe />;
  return (
    <>
      <RecipeHeader title={recipe.title} image={null} stats={recipe} actions={<>
        <ShareRecipeButton id={id} title={recipe.title} />
        {user && <AddRecipeButton recipe={{ id, title: recipe.title, image: null }} onLog={() => onLog(logEntry(recipe))} />}
      </>} />
      <RecipeBody recipe={recipe} about={recipe.note && <RecipeNote note={recipe.note} />} />
    </>
  );
}

export function RecipeView() {
  const { user } = useAuth();
  const { id } = readRecipePath(usePathname());
  const { recipes, ready, error } = useRecipes();
  const [logging, setLogging] = useState<LogEntry | null>(null);
  const own = recipes.find((recipe): recipe is OwnRecipe => recipe.kind === "own" && recipe.id === id);

  return (
    <>
      {/^[1-9]\d*$/.test(id) ? <ProviderRecipeView key={id} recipeId={Number(id)} onLog={setLogging} />
        : own ? <OwnRecipeView key={id} recipe={own} onLog={setLogging} />
        : user && error ? <Alert type="error" showIcon title="Could not load your recipes." />
        : user && !ready ? <RecipeSkeleton />
        : <SharedRecipeView key={id} id={id} onLog={setLogging} />}
      {logging && <IntakeModal open initial={{ ...logging, category: "Meal", amount: "1 serving" }} onClose={() => setLogging(null)} />}
    </>
  );
}
