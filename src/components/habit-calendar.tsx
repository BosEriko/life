"use client";

import { useMemo, useState } from "react";
import { EditOutlined } from "@ant-design/icons";
import { Button, Card, Flex, Grid, Spin, theme, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { CategoryGlyph } from "@/components/finance-category-icon";
import { HabitEditor } from "@/components/habit-editor";
import { Icon } from "@/components/icon";
import { useUnitsContext } from "@/components/units-provider";
import { accentColor } from "@/lib/accents";
import type { HabitDefinition, HabitTone } from "@/lib/habits";
import { useHealthData } from "@/components/health-data-provider";
import { useHealthHistory } from "@/components/use-health-history";
import { mergeById, mergeByDate } from "@/lib/merge-records";
import { isOutsideEatingWindow } from "@/lib/eating-window";
import { Tip } from "@/components/tip";
import {
  TERRACOTTA,
  TERRACOTTA_DARK,
  useIsDark,
} from "@/components/theme-provider";
import { type HabitEntry } from "@/models/users/habits";
import { dailyIntake, type DailyIntake } from "@/models/users/intake";

const WEEKS = 26;
const WEEKS_SM = 13;
const CELL = 11;
const GAP = 3;

const GROUPS: { tone: HabitTone; title: string }[] = [
  { tone: "good", title: "Good habits" },
  { tone: "bad", title: "Bad habits" },
];

export function HabitCalendar({ throughDate }: { throughDate: Dayjs }) {
  const { token } = theme.useToken();
  const isDark = useIsDark();
  const badColor = isDark ? TERRACOTTA_DARK : TERRACOTTA;
  const screens = Grid.useBreakpoint();
  const hoverTips = screens.md === true;
  const weeks = screens.md === false ? WEEKS_SM : WEEKS;

  const { profile } = useUnitsContext();
  const [editing, setEditing] = useState<HabitTone | null>(null);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(
    null,
  );

  const {
    habits,
    intake: intakeWindow,
    ideals,
    cutoff,
    ready,
  } = useHealthData();
  const eatWindow = ideals.eatingWindow;
  const hasWindow = !!(eatWindow.start && eatWindow.end);
  const windowStart = throughDate
    .startOf("day")
    .subtract(weeks * 7 - 1, "day")
    .format("YYYY-MM-DD");
  const needHistory = windowStart < cutoff;
  const history = useHealthHistory(needHistory, cutoff);
  const loaded = ready && (!needHistory || history.ready);

  const entries = useMemo(
    () => mergeByDate(habits, history.habits),
    [habits, history.habits],
  );
  const intake = useMemo(
    () => mergeById(intakeWindow, history.intake),
    [intakeWindow, history.intake],
  );

  const last7 = useMemo(
    () =>
      new Set(
        Array.from({ length: 7 }, (_, index) =>
          throughDate
            .startOf("day")
            .subtract(index, "day")
            .format("YYYY-MM-DD"),
        ),
      ),
    [throughDate],
  );

  const byDate = useMemo(() => {
    const map = new Map<string, HabitEntry>();
    for (const entry of entries) map.set(entry.date, entry);
    return map;
  }, [entries]);

  const intakeByDate = useMemo<Map<string, DailyIntake>>(
    () => dailyIntake(intake),
    [intake],
  );

  const outsideWindowByDate = useMemo(() => {
    const set = new Set<string>();
    if (!hasWindow) return set;
    for (const entry of intake) {
      if (isOutsideEatingWindow(entry.time, eatWindow)) set.add(entry.date);
    }
    return set;
  }, [intake, hasWindow, eatWindow]);

  const isOn = useMemo(() => {
    return (habit: HabitDefinition, dateKey: string): boolean => {
      if (!habit.tracked) return byDate.get(dateKey)?.done[habit.id] === true;
      if (habit.id === "ateOutsideWindow") return outsideWindowByDate.has(dateKey);
      const day = intakeByDate.get(dateKey);
      return habit.id === "junkDrink" ? day?.junkDrink === true : day?.junkFood === true;
    };
  }, [byDate, intakeByDate, outsideWindowByDate]);

  const days = useMemo(() => {
    const end = throughDate.startOf("day");
    const start = end.subtract(weeks * 7 - 1, "day");
    return Array.from({ length: weeks * 7 }, (_, index) => ({
      key: start.add(index, "day").format("YYYY-MM-DD"),
    }));
  }, [throughDate, weeks]);

  const figure = (habit: HabitDefinition) => {
    if (habit.tone === "good") {
      const on = [...last7].filter((date) => isOn(habit, date)).length;
      return `${Math.round((on / 7) * 100)}% consistency`;
    }
    const on = days.filter((day) => isOn(habit, day.key)).length;
    return `${on} ${on === 1 ? "day" : "days"} logged`;
  };

  return (
    <div>
      {!loaded ? (
        <Card
          styles={{ body: { padding: 28 } }}
          style={{
            borderColor: token.colorBorderSecondary,
            borderRadius: token.borderRadiusLG,
            boxShadow: token.boxShadowTertiary,
          }}
        >
          <Typography.Title level={5}>
            <Icon name="habits" />
            Habits
          </Typography.Title>
          <Flex justify="center" style={{ padding: 24 }}>
            <Spin />
          </Flex>
        </Card>
      ) : (
        <Flex vertical gap={24}>
          {GROUPS.map((group) => {
            const habits = profile.habits.filter(
              (habit) => habit.tone === group.tone && !habit.hidden && (habit.id !== "ateOutsideWindow" || hasWindow),
            );
            return (
            <Card
              key={group.title}
              styles={{ body: { padding: 28 } }}
              style={{
                borderColor: token.colorBorderSecondary,
                borderRadius: token.borderRadiusLG,
                boxShadow: token.boxShadowTertiary,
              }}
            >
              <Flex align="center" justify="space-between" gap={8} style={{ marginBottom: 12 }}>
                <Typography.Title level={5} style={{ margin: 0 }}>
                  <Icon name="habits" />
                  {group.title}
                </Typography.Title>
                <Button size="small" aria-label={`Edit ${group.title.toLowerCase()}`} icon={<EditOutlined />} onClick={() => setEditing(group.tone)}>Edit</Button>
              </Flex>
              {habits.length === 0 && <Typography.Text type="secondary">Nothing to show. Use Edit to add or show a habit.</Typography.Text>}
              <div style={{ overflowX: "auto", paddingBottom: 4 }}>
                <Flex
                  vertical
                  style={{
                    width: weeks * (CELL + GAP) - GAP,
                    minWidth: "100%",
                  }}
                  onMouseOver={(event) => {
                    if (!hoverTips) return;
                    const cell = (
                      event.target as HTMLElement
                    ).closest<HTMLElement>("[data-date]");
                    if (!cell?.dataset.date) return;
                    const rect = cell.getBoundingClientRect();
                    setTip({
                      text: dayjs(cell.dataset.date).format(
                        "ddd, MMM D, YYYY",
                      ),
                      x: rect.left + rect.width / 2,
                      y: rect.top,
                    });
                  }}
                  onMouseLeave={() => setTip(null)}
                >
                  <Flex vertical gap={14}>
                    {habits.map((habit) => (
                      <div key={habit.id}>
                        <Flex
                          align="center"
                          justify="space-between"
                          gap={8}
                          style={{ marginBottom: 4 }}
                        >
                          <Typography.Text
                            type="secondary"
                            style={{ fontSize: 12 }}
                          >
                            <CategoryGlyph icon={habit.icon} style={{ width: 14, marginRight: 8, color: group.tone === "good" ? accentColor("habits", isDark) : undefined }} />
                            {habit.name}
                          </Typography.Text>
                          <Tip
                            placement="left"
                            title={
                              habit.tone === "good"
                                ? "How many of the last 7 days you did this, out of 7."
                                : habit.id === "ateOutsideWindow"
                                  ? `Days with any eating outside your window, over the ${weeks} weeks shown.`
                                  : habit.tracked
                                    ? `Days with junk logged, over the ${weeks} weeks shown.`
                                    : `Days you checked this, over the ${weeks} weeks shown.`
                            }
                          >
                            <Typography.Text
                              type="secondary"
                              style={{ fontSize: 12, cursor: "help" }}
                            >
                              {figure(habit)}
                            </Typography.Text>
                          </Tip>
                        </Flex>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateRows: `repeat(7, ${CELL}px)`,
                            gridAutoFlow: "column",
                            gap: GAP,
                          }}
                        >
                          {days.map((day) => {
                            const on = isOn(habit, day.key);
                            const background = on
                              ? habit.tone === "bad"
                                ? badColor
                                : token.colorSuccess
                              : token.colorFillSecondary;
                            return (
                              <div
                                key={day.key}
                                data-date={day.key}
                                style={{
                                  width: CELL,
                                  height: CELL,
                                  borderRadius: 2,
                                  background,
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </Flex>
                </Flex>
              </div>
            </Card>
            );
          })}
        </Flex>
      )}

      {editing && <HabitEditor tone={editing} onClose={() => setEditing(null)} />}

      {tip ? (
        <div
          style={{
            position: "fixed",
            left: tip.x,
            top: tip.y - 8,
            transform: "translate(-50%, -100%)",
            padding: "4px 8px",
            fontSize: 12,
            lineHeight: 1.4,
            whiteSpace: "nowrap",
            borderRadius: token.borderRadiusSM,
            background: token.colorBgSpotlight,
            color: token.colorTextLightSolid,
            pointerEvents: "none",
            zIndex: 1000,
          }}
        >
          {tip.text}
        </div>
      ) : null}
    </div>
  );
}
