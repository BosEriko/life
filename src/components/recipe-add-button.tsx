"use client";

import { useState } from "react";
import { App, Button, DatePicker, Dropdown, Flex, Form, Segmented, theme } from "antd";
import { CalendarOutlined, HeartFilled, HeartOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { Icon } from "@/components/icon";
import { MEAL_SLOTS, SLOT_LABELS, type MealSlot } from "@/lib/meal-plan";
import { savePlannedMeal } from "@/models/users/meal-plans";

type PlanRecipe = { id: string; title: string; image: string | null };

function PlanRecipeModal({ recipe, onClose }: { recipe: PlanRecipe; onClose: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [day, setDay] = useState(() => dayjs());
  const [slot, setSlot] = useState<MealSlot>("dinner");

  function plan() {
    if (!user) return;
    void savePlannedMeal(user.uid, { id: crypto.randomUUID(), day: day.format("YYYY-MM-DD"), slot, title: recipe.title, recipeId: recipe.id, image: recipe.image, addedAt: new Date().toISOString() }).catch(() => message.error("Could not plan the meal."));
    message.success(navigator.onLine ? `Added to ${SLOT_LABELS[slot].toLowerCase()} on ${day.format("ddd, MMM D")}.` : "Added offline. It will sync when you reconnect.");
    onClose();
  }

  return (
    <AppModal open title="Add to meal plan" onCancel={onClose} footer={<Flex justify="flex-end"><Button type="primary" onClick={plan}>Add to meal plan</Button></Flex>}>
      <Form layout="vertical" onFinish={plan}>
        <Form.Item label="Day" style={{ marginBottom: 16 }}>
          <DatePicker aria-label="Day" allowClear={false} inputReadOnly format="ddd, MMM D, YYYY" value={day} onChange={(date) => date && setDay(date)} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item label="Meal" style={{ marginBottom: 0 }}>
          <Segmented block styles={{ label: { paddingInline: 4 } }} aria-label="Meal" value={slot} onChange={setSlot} options={MEAL_SLOTS.map((value) => ({ value, label: SLOT_LABELS[value] }))} />
        </Form.Item>
      </Form>
    </AppModal>
  );
}

export function AddRecipeButton({ recipe, saved = false, onToggleSave, onLog }: { recipe: PlanRecipe; saved?: boolean; onToggleSave?: () => void; onLog?: () => void }) {
  const { token } = theme.useToken();
  const [planning, setPlanning] = useState(false);
  return (
    <>
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{
          items: [
            ...(onToggleSave ? [{ key: "save", icon: saved ? <HeartFilled style={{ color: token.colorError }} /> : <HeartOutlined />, label: saved ? "Remove from saved" : "Save", onClick: onToggleSave }] : []),
            ...(onLog ? [{ key: "log", icon: <Icon name="intake" style={{ marginRight: 8, opacity: 1, color: "inherit", fontSize: 12, width: 12 }} />, label: "Log to Health", onClick: onLog }] : []),
            { key: "plan", icon: <CalendarOutlined />, label: "Add to meal plan", onClick: () => setPlanning(true) },
          ],
        }}
      >
        <Button type="primary" icon={<PlusOutlined />}>Add</Button>
      </Dropdown>
      {planning && <PlanRecipeModal recipe={recipe} onClose={() => setPlanning(false)} />}
    </>
  );
}
