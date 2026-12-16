"use client";

import { useState } from "react";
import { App, Button, Flex, Form, Input, InputNumber, Typography } from "antd";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { MoreOptions } from "@/components/more-options";
import { RECIPE_LIMITS, recipeLines, recipeValidation, type OwnRecipe } from "@/lib/recipes";
import { saveOwnRecipe } from "@/models/users/recipes";

export function RecipeModal({ initial, onClose }: { initial?: OwnRecipe; onClose: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [servings, setServings] = useState<number | null>(initial?.servings ?? 2);
  const [minutes, setMinutes] = useState<number | null>(initial?.minutes ?? null);
  const [ingredients, setIngredients] = useState(initial?.ingredients.join("\n") ?? "");
  const [steps, setSteps] = useState(initial?.steps.join("\n") ?? "");
  const [calories, setCalories] = useState<number | null>(initial?.calories ?? null);
  const [sodium, setSodium] = useState<number | null>(initial?.sodium ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const [problem, setProblem] = useState<string | null>(null);

  function save() {
    if (!user) return;
    const recipe: OwnRecipe = {
      id: initial?.id ?? crypto.randomUUID(),
      kind: "own",
      title: title.trim(),
      servings: servings ?? 0,
      minutes,
      ingredients: recipeLines(ingredients),
      steps: recipeLines(steps),
      calories,
      sodium,
      note: note.trim(),
      shared: initial?.shared ?? false,
      createdAt: initial?.createdAt || new Date().toISOString(),
    };
    const invalid = recipeValidation(recipe);
    setProblem(invalid);
    if (invalid) return;
    void saveOwnRecipe(user.uid, recipe).catch(() => message.error("Could not save the recipe."));
    message.success(navigator.onLine ? "Recipe saved." : "Saved offline. It will sync when you reconnect.");
    onClose();
  }

  return (
    <AppModal open title={initial ? "Edit recipe" : "Add recipe"} onCancel={onClose} footer={<Flex justify="flex-end"><Button type="primary" onClick={save}>{initial ? "Save changes" : "Add recipe"}</Button></Flex>}>
      <Form layout="vertical" onFinish={save}>
        <Form.Item label="Name" required style={{ marginBottom: 16 }}>
          <Input aria-label="Recipe name" autoFocus maxLength={RECIPE_LIMITS.title} placeholder="e.g. Chicken adobo" value={title} onChange={(event) => setTitle(event.target.value)} />
        </Form.Item>
        <Flex gap={12}>
          <Form.Item label="Servings" required style={{ flex: 1, minWidth: 0, marginBottom: 16 }}>
            <InputNumber aria-label="Servings" min={1} max={100} precision={0} value={servings} onChange={setServings} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item label="Time" style={{ flex: 1, minWidth: 0, marginBottom: 16 }}>
            <InputNumber aria-label="Minutes to make" min={1} max={1440} precision={0} suffix="min" value={minutes} onChange={setMinutes} style={{ width: "100%" }} />
          </Form.Item>
        </Flex>
        <Form.Item label="Ingredients" required style={{ marginBottom: 16 }}>
          <Input.TextArea aria-label="Ingredients, one per line" autoSize={{ minRows: 3, maxRows: 8 }} placeholder={"One per line, e.g.\n1 kg chicken\n1/2 cup soy sauce"} value={ingredients} onChange={(event) => setIngredients(event.target.value)} />
        </Form.Item>
        <Form.Item label="Steps" style={{ marginBottom: 16 }}>
          <Input.TextArea aria-label="Steps, one per line" autoSize={{ minRows: 3, maxRows: 8 }} placeholder="One per line" value={steps} onChange={(event) => setSteps(event.target.value)} />
        </Form.Item>
        <MoreOptions summary={[calories != null && `${calories} kcal`, sodium != null && `${sodium} mg sodium`, note.trim() && "Has a note"]}>
          <Flex gap={12}>
            <Form.Item label="Calories per serving" style={{ flex: 1, minWidth: 0, marginBottom: 0 }}>
              <InputNumber aria-label="Calories per serving" min={0} max={15000} precision={0} suffix="kcal" value={calories} onChange={setCalories} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item label="Sodium per serving" style={{ flex: 1, minWidth: 0, marginBottom: 0 }}>
              <InputNumber aria-label="Sodium per serving" min={0} max={30000} precision={0} suffix="mg" value={sodium} onChange={setSodium} style={{ width: "100%" }} />
            </Form.Item>
          </Flex>
          <Form.Item label="Note" style={{ marginBottom: 0 }}>
            <Input.TextArea aria-label="Recipe note" maxLength={RECIPE_LIMITS.note} autoSize={{ minRows: 1, maxRows: 4 }} value={note} onChange={(event) => setNote(event.target.value)} />
          </Form.Item>
        </MoreOptions>
        {problem && <Typography.Paragraph type="danger" role="alert" style={{ margin: "12px 0 0" }}>{problem}</Typography.Paragraph>}
      </Form>
    </AppModal>
  );
}
