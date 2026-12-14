"use client";

import type { ReactNode } from "react";
import { Collapse, Flex, Switch, Typography } from "antd";

export function MoreOptions({ summary, children }: { summary: (string | false | null | undefined)[]; children: ReactNode }) {
  const text = summary.filter(Boolean).join(" · ");
  return (
    <Collapse size="small" items={[{
      key: "more",
      label: <>More options{text && <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, overflowWrap: "anywhere" }}>{text}</Typography.Text>}</>,
      children: <Flex vertical gap={16}>{children}</Flex>,
    }]} />
  );
}

export function OptionSwitch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Flex align="center" justify="space-between" gap={16}>
      <div style={{ minWidth: 0 }}>
        <div>{label}</div>
        {hint && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{hint}</Typography.Text>}
      </div>
      <Switch aria-label={label} checked={checked} disabled={disabled} onChange={onChange} />
    </Flex>
  );
}
