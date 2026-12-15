"use client";

import { AppModal } from "@/components/app-modal";

import { useState } from "react";
import { App, Checkbox, DatePicker, Flex, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useAuth } from "@/components/auth-provider";
import { useHabitDoc } from "@/components/use-day-records";
import { Icon } from "@/components/icon";
import { useUnitsContext } from "@/components/units-provider";
import { relativeDate, todayKey } from "@/models/users/dailies";
import { saveHabits } from "@/models/users/habits";

export function HabitModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { profile } = useUnitsContext();
  const [date, setDate] = useState<Dayjs>(() => dayjs());
  const [override, setOverride] = useState<Record<string, boolean>>({});

  const dateKey = date.format("YYYY-MM-DD");

  const entry = useHabitDoc(dateKey, open);

  const groups = [
    { tone: "good", label: "Good habits" },
    { tone: "bad", label: "Bad habits" },
  ].map((group) => ({ ...group, habits: profile.habits.filter((habit) => habit.tone === group.tone && !habit.tracked && !habit.hidden) })).filter((group) => group.habits.length > 0);

  function changeDate(next: Dayjs) {
    setDate(next);
    setOverride({});
  }

  function handleClose() {
    setDate(dayjs());
    setOverride({});
    onClose();
  }

  function toggle(id: string, value: boolean) {
    if (!user) return;
    setOverride((prev) => ({ ...prev, [id]: value }));
    saveHabits(user.uid, dateKey, id, value).catch(() =>
      message.error("Could not save."),
    );
    message.success(navigator.onLine ? "Saved" : "Saved offline · will sync");
  }

  return (
    <AppModal
      open={open}
      centered
      title={
        <>
          <Icon name="habits" />
          Habits
        </>
      }
      footer={null}
      onCancel={handleClose}
    >
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
        Your daily habits. Changes save automatically.
      </Typography.Paragraph>

      <Flex vertical gap={14} style={{ marginBottom: 8 }}>
        <DatePicker
          value={date}
          onChange={(value) => value && changeDate(value)}
          format="YYYY-MM-DD"
          allowClear={false}
          inputReadOnly
          maxDate={dayjs(todayKey())}
          style={{ width: "100%" }}
        />

        <Flex vertical gap={6}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <Icon name="habits" />
            {relativeDate(dateKey)}
          </Typography.Text>
          {groups.length === 0 && <Typography.Text type="secondary">No habits to check off. Add or show some from the habit cards in Health.</Typography.Text>}
          {groups.map((group) => (
            <div key={group.tone}>
              {(groups.length > 1 || group.tone === "bad") && <Typography.Text strong style={{ display: "block", fontSize: 13, margin: "8px 0 6px" }}>{group.label}</Typography.Text>}
              <Flex gap={20} wrap align="center" style={{ rowGap: 10 }}>
                {group.habits.map((habit) => (
                  <Checkbox key={habit.id} checked={override[habit.id] ?? entry?.done[habit.id] ?? false} onChange={(event) => toggle(habit.id, event.target.checked)}>
                    <span style={{ overflowWrap: "anywhere" }}>{habit.name}</span>
                  </Checkbox>
                ))}
              </Flex>
            </div>
          ))}
        </Flex>
      </Flex>
    </AppModal>
  );
}
