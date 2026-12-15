"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert, App, Button, Card, Checkbox, Flex, Grid, InputNumber, Skeleton, Typography, theme } from "antd";
import { ArrowLeftOutlined, EditOutlined, HeartFilled, HeartOutlined } from "@ant-design/icons";
import { useAuth } from "@/components/auth-provider";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { IntakeModal } from "@/components/intake-modal";
import { PageHeading } from "@/components/page-heading";
import { RecipeModal } from "@/components/recipe-modal";
import { useRecipes } from "@/components/recipes-provider";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useOnline } from "@/components/use-online";
import { scaleIngredient, type OwnRecipe, type RecipeDetails as Details, type SavedRecipe } from "@/lib/recipes";
import { fetchRecipeDetails } from "@/models/recipe-feed";
import { deleteRecipe } from "@/models/users/recipes";

type LogEntry = { name: string; calories: number | null; sodium: number | null };

function TickList({ items, numbered = false }: { items: string[]; numbered?: boolean }) {
  const [ticked, setTicked] = useState<number[]>([]);
  return (
    <Flex vertical gap={10}>
      {items.map((item, index) => {
        const done = ticked.includes(index);
        return (
          <Checkbox key={index} checked={done} onChange={() => setTicked(done ? ticked.filter((value) => value !== index) : [...ticked, index])}>
            <Typography.Text delete={done} type={done ? "secondary" : undefined} style={{ overflowWrap: "anywhere" }}>{numbered && <strong>{index + 1}. </strong>}{item}</Typography.Text>
          </Checkbox>
        );
      })}
    </Flex>
  );
}

function recipeFacts(recipe: Pick<Details, "minutes" | "calories" | "sodium">) {
  return [
    recipe.minutes != null && `${recipe.minutes} min`,
    recipe.calories != null && `${recipe.calories.toLocaleString()} kcal per serving`,
    recipe.sodium != null && `${recipe.sodium.toLocaleString()} mg sodium per serving`,
  ].filter(Boolean).join(" · ");
}

function LogButton({ recipe, onLog }: { recipe: Pick<Details, "title" | "calories" | "sodium">; onLog: (entry: LogEntry) => void }) {
  return <Button type="primary" icon={<Icon name="intake" style={{ marginRight: 0, opacity: 1, color: "inherit" }} />} onClick={() => onLog({ name: recipe.title, calories: recipe.calories, sodium: recipe.sodium })}>Log to Health</Button>;
}

function RecipeBody({ recipe, note }: { recipe: Pick<Details, "servings" | "ingredients" | "steps" | "sourceUrl">; note?: string }) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const [servings, setServings] = useState(recipe.servings);
  const factor = recipe.servings && servings ? servings / recipe.servings : 1;
  const card = { minWidth: 0, boxShadow: token.boxShadowTertiary };
  return (
    <div style={{ display: "grid", gridTemplateColumns: screens.md === true ? "minmax(0, 2fr) minmax(0, 3fr)" : "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
      <Card title="Ingredients" style={card} extra={recipe.servings != null && <Flex align="center" gap={8}>
        <Typography.Text type="secondary">Servings</Typography.Text>
        <InputNumber aria-label="Servings to make" size="small" min={1} max={100} precision={0} value={servings} onChange={(value) => setServings(value ?? recipe.servings)} style={{ width: 72 }} />
      </Flex>}>
        <TickList items={recipe.ingredients.map((line) => scaleIngredient(line, factor))} />
        {factor !== 1 && recipe.steps.length > 0 && <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 12 }}>Amounts and times written in the steps are for {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"}.</Typography.Text>}
      </Card>
      <Flex vertical gap={16} style={{ minWidth: 0 }}>
        <Card title="Steps" style={card}>
          {recipe.steps.length > 0 ? <TickList items={recipe.steps} numbered /> : <Typography.Text type="secondary">{recipe.sourceUrl ? <>The steps are on the <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">original site</a>.</> : "No steps added."}</Typography.Text>}
        </Card>
        {note && <Card title="Note" style={card}><Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note}</Typography.Paragraph></Card>}
      </Flex>
    </div>
  );
}

function BackLink() {
  return <Link href="/recipe" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 16 }}><ArrowLeftOutlined />All recipes</Link>;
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
    router.replace("/recipe");
  }

  return (
    <>
      <PageHeading title={<span style={{ overflowWrap: "anywhere" }}>{recipe.title}</span>} subtitle={recipeFacts(recipe)} extra={<>
        <ConfirmDeleteButton ariaLabel="Delete recipe" tooltip="Delete recipe" hint="Tap again to delete this recipe" onConfirm={remove} />
        <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit</Button>
        <LogButton recipe={recipe} onLog={onLog} />
      </>} />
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
      <PageHeading title={<span style={{ overflowWrap: "anywhere" }}>{title ?? "Recipe"}</span>} subtitle={details ? recipeFacts(details) : undefined} extra={title ? <>
        <Button icon={saved ? <HeartFilled style={{ color: token.colorError }} /> : <HeartOutlined />} aria-pressed={saved} onClick={() => toggleSave({ recipeId, title, image })}>{saved ? "Saved" : "Save"}</Button>
        {details && <LogButton recipe={details} onLog={onLog} />}
      </> : undefined} />
      {image && <div style={{ position: "relative", height: "clamp(200px, 40vw, 360px)", marginBottom: 16, borderRadius: token.borderRadiusLG, overflow: "hidden", background: token.colorFillSecondary }}>
        <Image src={image} alt="" fill unoptimized loading="eager" style={{ objectFit: "cover" }} />
      </div>}
      {!current ? <Card><Skeleton active paragraph={{ rows: 6 }} /></Card> : !details ? (
        <Alert type="warning" showIcon title={online ? "Could not load this recipe." : "You're offline. Connect to see the ingredients and steps."} action={<Button size="small" onClick={() => setAttempt(attempt + 1)}>Retry</Button>} />
      ) : <RecipeBody recipe={details} />}
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "16px 0 0", overflowWrap: "anywhere" }}>
        {details && (details.sourceUrl || details.sourceName) && <>Recipe from {details.sourceUrl ? <a href={details.sourceUrl} target="_blank" rel="noopener noreferrer">{details.sourceName ?? "the original site"}</a> : details.sourceName}. </>}
        <SpoonacularCredit />
        {details && ". Nutrition is an estimate. Check the ingredients yourself if you have allergies."}
      </Typography.Paragraph>
    </>
  );
}

export function RecipeView() {
  const id = useSearchParams().get("id") ?? "";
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
