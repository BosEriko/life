"use client";

import { useState } from "react";
import Image from "next/image";
import { Alert, App, Button, DatePicker, Dropdown, Flex, Popconfirm, Skeleton, Typography, theme } from "antd";
import { CalendarOutlined, HeartFilled, HeartOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { ChefHatIcon } from "@/components/chef-hat-icon";
import { Icon } from "@/components/icon";
import { useMealWeeks } from "@/components/use-meal-weeks";
import { MEAL_SLOTS, SLOT_LABELS, weekStart, type MealSlot, type PlannedMeal } from "@/lib/meal-plan";
import { savePlannedMeal } from "@/models/users/meal-plans";

type PlanRecipe = { id: string; title: string; image: string | null };

function PlanRecipeModal({ recipe, onClose }: { recipe: PlanRecipe; onClose: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [day, setDay] = useState(() => dayjs());
  const key = day.format("YYYY-MM-DD");
  const { meals, ready, error } = useMealWeeks(weekStart(key));

  function plan(slot: MealSlot, replaced: PlannedMeal[]) {
    if (!user) return;
    void savePlannedMeal(user.uid, { id: crypto.randomUUID(), day: key, slot, title: recipe.title, recipeId: recipe.id, image: recipe.image, addedAt: new Date().toISOString() }, replaced).catch(() => message.error("Could not plan the meal."));
    message.success(navigator.onLine ? `${replaced.length > 0 ? "Replaced" : "Added to"} ${SLOT_LABELS[slot].toLowerCase()} on ${day.format("ddd, MMM D")}.` : "Saved offline. It will sync when you reconnect.");
    onClose();
  }

  return (
    <AppModal open title="Add to meal plan" onCancel={onClose} footer={null}>
      <DatePicker aria-label="Day" allowClear={false} inputReadOnly format="ddd, MMM D, YYYY" value={day} onChange={(date) => date && setDay(date)} style={{ width: "100%", marginBottom: 8 }} />
      {error ? <Alert type="error" showIcon title="Could not load your meal plan." style={{ marginTop: 8 }} /> : !ready ? <Skeleton active title={false} paragraph={{ rows: 4 }} style={{ paddingTop: 12 }} /> : MEAL_SLOTS.map((slot, index) => {
        const planned = meals.filter((meal) => meal.day === key && meal.slot === slot);
        const titles = planned.map((meal) => meal.title).join(", ");
        const image = planned[0]?.image;
        const label = SLOT_LABELS[slot];
        return (
          <Flex key={slot} align="center" gap={12} style={{ paddingBlock: 12, borderTop: index > 0 ? `1px solid ${token.colorBorderSecondary}` : undefined }}>
            <span style={{ position: "relative", width: 44, height: 44, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: token.borderRadius, overflow: "hidden", background: token.colorFillSecondary, color: token.colorTextTertiary, fontSize: 20 }}>
              {image ? <Image src={image} alt="" fill unoptimized style={{ objectFit: "cover" }} /> : planned.length > 0 ? <ChefHatIcon /> : <Icon name="intake" style={{ margin: 0, opacity: 1, color: "inherit", fontSize: 18 }} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>{label}</Typography.Text>
              <Typography.Text type={titles ? undefined : "secondary"} style={{ display: "block", overflowWrap: "anywhere" }}>{titles || "Nothing planned"}</Typography.Text>
            </div>
            {planned.length === 0 ? <Button type="primary" aria-label={`Add to ${label.toLowerCase()}`} onClick={() => plan(slot, [])}>Add</Button>
              : planned.length === 1 && planned[0].recipeId === recipe.id ? <Button disabled>Added</Button>
              : (
                <Popconfirm title={`Replace ${label.toLowerCase()}?`} description={`${recipe.title} will replace ${titles}.`} okText="Replace" cancelText="Keep" placement="topRight" styles={{ root: { maxWidth: "min(320px, calc(100vw - 32px))" } }} onConfirm={() => plan(slot, planned)}>
                  <Button aria-label={`Replace ${label.toLowerCase()}`}>Replace</Button>
                </Popconfirm>
              )}
          </Flex>
        );
      })}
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
