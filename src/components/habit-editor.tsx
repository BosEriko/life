"use client";

import { useState } from "react";
import { App, Button, Flex, Form, Input, Switch, Typography, theme } from "antd";
import { EditOutlined, PlusOutlined } from "@ant-design/icons";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { CategoryGlyph } from "@/components/finance-category-icon";
import { IconColorButton } from "@/components/icon-color-button";
import { TERRACOTTA, TERRACOTTA_DARK, useIsDark } from "@/components/theme-provider";
import { Tip } from "@/components/tip";
import { useUnitsContext } from "@/components/units-provider";
import { accentColor } from "@/lib/accents";
import { HABIT_LIMITS, habitValidation, type HabitDefinition, type HabitTone } from "@/lib/habits";
import { deleteHabit, saveHabit, saveHabitHidden } from "@/models/users/profile";

export function HabitEditor({ tone, onClose }: { tone: HabitTone; onClose: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const dark = useIsDark();
  const color = tone === "good" ? accentColor("habits", dark) : dark ? TERRACOTTA_DARK : TERRACOTTA;
  const { profile } = useUnitsContext();
  const [draft, setDraft] = useState<HabitDefinition | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const habits = profile.habits.filter((habit) => habit.tone === tone);
  const existing = !!draft && habits.some((habit) => habit.id === draft.id);

  function edit(habit: HabitDefinition | null) {
    setProblem(null);
    setDraft(habit);
  }

  function add() {
    edit({ id: crypto.randomUUID(), name: "", icon: "star", tone, order: habits.reduce((max, habit) => Math.max(max, habit.order + 1), 0), hidden: false, tracked: false });
  }

  function save() {
    if (!user || !draft) return;
    const invalid = habitValidation(draft, profile.habits);
    setProblem(invalid);
    if (invalid) return;
    void saveHabit(user.uid, { ...draft, name: draft.name.trim() }).catch(() => message.error("Could not save the habit."));
    message.success(navigator.onLine ? "Habit saved." : "Saved offline. It will sync when you reconnect.");
    setDraft(null);
  }

  function toggle(habit: HabitDefinition, shown: boolean) {
    if (user) void saveHabitHidden(user.uid, habit.id, !shown).catch(() => message.error("Could not save."));
  }

  function remove(habit: HabitDefinition) {
    if (!user) return;
    void deleteHabit(user.uid, habit.id).catch(() => message.error("Could not delete the habit."));
    message.success(navigator.onLine ? "Habit deleted." : "Deleted offline. It will sync when you reconnect.");
  }

  if (draft) return (
    <AppModal open title={existing ? "Edit habit" : `Add ${tone} habit`} onCancel={onClose} footer={<Flex justify="space-between"><Button onClick={() => edit(null)}>Back</Button><Button type="primary" onClick={save}>{existing ? "Save changes" : "Add habit"}</Button></Flex>}>
      <Form layout="vertical" onFinish={save}>
        <Form.Item label="Name" required validateStatus={problem ? "error" : undefined} help={problem ?? undefined} style={{ marginBottom: 0 }}>
          <Flex gap={8}>
            <IconColorButton icon={draft.icon} color={color} onIcon={(icon) => setDraft({ ...draft, icon })} />
            <Input aria-label="Habit name" autoFocus maxLength={HABIT_LIMITS.name} placeholder={tone === "good" ? "e.g. Read a book" : "e.g. Smoking"} value={draft.name} onChange={(event) => edit({ ...draft, name: event.target.value })} />
          </Flex>
        </Form.Item>
      </Form>
    </AppModal>
  );

  return (
    <AppModal open title={tone === "good" ? "Good habits" : "Bad habits"} onCancel={onClose} footer={<Flex justify="flex-end"><Button type="primary" icon={<PlusOutlined />} onClick={add}>Add habit</Button></Flex>}>
      <Flex vertical gap={6}>
        {habits.length === 0 && <Typography.Text type="secondary">No habits yet.</Typography.Text>}
        {habits.map((habit) => (
          <Flex key={habit.id} align="center" gap={12} style={{ padding: "8px 12px", borderRadius: token.borderRadius, background: token.colorFillSecondary }}>
            <CategoryGlyph icon={habit.icon} style={{ width: 18, flexShrink: 0, color: habit.hidden ? token.colorTextTertiary : undefined }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Typography.Text type={habit.hidden ? "secondary" : undefined} style={{ display: "block", overflowWrap: "anywhere" }}>{habit.name}</Typography.Text>
              {habit.tracked && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{habit.id !== "ateOutsideWindow" ? "From your food and drink log" : "From your food and drink log, once an eating window is set"}</Typography.Text>}
            </div>
            {!habit.tracked && <Flex gap={2}>
              <Tip title="Edit"><Button type="text" size="small" aria-label={`Edit ${habit.name}`} icon={<EditOutlined />} onClick={() => edit(habit)} /></Tip>
              <ConfirmDeleteButton ariaLabel={`Delete ${habit.name}`} tooltip="Delete" hint="Tap again to delete. Hide it instead to keep its history." onConfirm={() => remove(habit)} />
            </Flex>}
            <Switch size="small" aria-label={`Show ${habit.name}`} checked={!habit.hidden} onChange={(shown) => toggle(habit, shown)} />
          </Flex>
        ))}
      </Flex>
    </AppModal>
  );
}
