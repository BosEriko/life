"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Alert, Button, Checkbox, Flex, InputNumber, Skeleton, Typography, theme } from "antd";
import { EditOutlined, HeartFilled, HeartOutlined } from "@ant-design/icons";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Icon } from "@/components/icon";
import { SpoonacularCredit } from "@/components/spoonacular-credit";
import { useOnline } from "@/components/use-online";
import { scaleIngredient, type OwnRecipe, type RecipeDetails as Details } from "@/lib/recipes";
import { fetchRecipeDetails } from "@/models/recipe-feed";

export type ProviderSelection = { recipeId: number; title: string; image: string | null };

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

function RecipeBody({ recipe, note, onLog }: { recipe: Pick<Details, "title" | "servings" | "minutes" | "ingredients" | "steps" | "calories" | "sodium" | "sourceUrl">; note?: string; onLog: (entry: LogEntry) => void }) {
  const [servings, setServings] = useState(recipe.servings);
  const factor = recipe.servings && servings ? servings / recipe.servings : 1;
  const facts = [
    recipe.minutes != null && `${recipe.minutes} min`,
    recipe.calories != null && `${recipe.calories.toLocaleString()} kcal per serving`,
    recipe.sodium != null && `${recipe.sodium.toLocaleString()} mg sodium per serving`,
  ].filter(Boolean).join(" · ");
  return (
    <Flex vertical gap={20}>
      {facts && <Typography.Text type="secondary">{facts}</Typography.Text>}
      <section>
        <Flex align="center" justify="space-between" gap={12} wrap style={{ marginBottom: 12 }}>
          <Typography.Title level={5} style={{ margin: 0 }}>Ingredients</Typography.Title>
          {recipe.servings != null && <Flex align="center" gap={8}>
            <Typography.Text type="secondary">Servings</Typography.Text>
            <InputNumber aria-label="Servings to make" size="small" min={1} max={100} precision={0} value={servings} onChange={(value) => setServings(value ?? recipe.servings)} style={{ width: 72 }} />
          </Flex>}
        </Flex>
        <TickList items={recipe.ingredients.map((line) => scaleIngredient(line, factor))} />
        {factor !== 1 && recipe.steps.length > 0 && <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 10 }}>Amounts and times written in the steps are for {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"}.</Typography.Text>}
      </section>
      <section>
        <Typography.Title level={5} style={{ margin: "0 0 12px" }}>Steps</Typography.Title>
        {recipe.steps.length > 0 ? <TickList items={recipe.steps} numbered /> : <Typography.Text type="secondary">{recipe.sourceUrl ? <>The steps are on the <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">original site</a>.</> : "No steps added."}</Typography.Text>}
      </section>
      {note && <Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note}</Typography.Paragraph>}
      <Button type="primary" icon={<Icon name="intake" style={{ marginRight: 0, opacity: 1, color: "inherit" }} />} onClick={() => onLog({ name: recipe.title, calories: recipe.calories, sodium: recipe.sodium })}>Log to Health</Button>
    </Flex>
  );
}

export function OwnRecipeDetails({ recipe, onClose, onEdit, onDelete, onLog }: { recipe: OwnRecipe; onClose: () => void; onEdit: () => void; onDelete: () => void; onLog: (entry: LogEntry) => void }) {
  return (
    <AppModal open title={recipe.title} onCancel={onClose} width={640} footer={<Flex justify="space-between" gap={8}>
      <ConfirmDeleteButton ariaLabel="Delete recipe" tooltip="Delete recipe" hint="Tap again to delete this recipe" onConfirm={onDelete} />
      <Button icon={<EditOutlined />} onClick={onEdit}>Edit</Button>
    </Flex>}>
      <RecipeBody recipe={{ ...recipe, sourceUrl: null }} note={recipe.note} onLog={onLog} />
    </AppModal>
  );
}

export function ProviderRecipeDetails({ selection, saved, onClose, onToggleSave, onLog }: { selection: ProviderSelection; saved: boolean; onClose: () => void; onToggleSave: () => void; onLog: (entry: LogEntry) => void }) {
  const { user } = useAuth();
  const { token } = theme.useToken();
  const online = useOnline();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; details: Details | null } | null>(null);
  const { recipeId } = selection;

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchRecipeDetails(user, recipeId)
      .then((details) => { if (active) setResult({ attempt, details }); })
      .catch(() => { if (active) setResult({ attempt, details: null }); });
    return () => { active = false; };
  }, [user, recipeId, attempt]);

  const current = result?.attempt === attempt ? result : null;
  const details = current?.details ?? null;
  const image = details?.image ?? selection.image;

  return (
    <AppModal open title={selection.title} onCancel={onClose} width={640} footer={<Flex justify="flex-end">
      <Button icon={saved ? <HeartFilled style={{ color: token.colorError }} /> : <HeartOutlined />} aria-pressed={saved} onClick={onToggleSave}>{saved ? "Saved" : "Save"}</Button>
    </Flex>}>
      {image && <div style={{ position: "relative", aspectRatio: "16 / 9", marginBottom: 16, borderRadius: token.borderRadiusLG, overflow: "hidden", background: token.colorFillSecondary }}>
        <Image src={image} alt="" fill unoptimized style={{ objectFit: "cover" }} />
      </div>}
      {!current ? <Skeleton active paragraph={{ rows: 6 }} /> : !details ? (
        <Alert type="warning" showIcon title={online ? "Could not load this recipe." : "You're offline. Connect to see the ingredients and steps."} action={<Button size="small" onClick={() => setAttempt(attempt + 1)}>Retry</Button>} />
      ) : <RecipeBody recipe={details} onLog={onLog} />}
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "16px 0 0", overflowWrap: "anywhere" }}>
        {details && (details.sourceUrl || details.sourceName) && <>Recipe from {details.sourceUrl ? <a href={details.sourceUrl} target="_blank" rel="noopener noreferrer">{details.sourceName ?? "the original site"}</a> : details.sourceName}. </>}
        <SpoonacularCredit />
        {details && ". Nutrition is an estimate. Check the ingredients yourself if you have allergies."}
      </Typography.Paragraph>
    </AppModal>
  );
}
