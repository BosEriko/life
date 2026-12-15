"use client";

import { Button, ColorPicker, Flex, Popover } from "antd";
import { DownOutlined } from "@ant-design/icons";
import { CategoryBadge } from "@/components/finance-category-icon";
import { FinanceIconPicker } from "@/components/finance-icon-picker";

export function IconColorButton({ icon, color, colors, onIcon, onColor }: { icon: string; color: string; colors?: string[]; onIcon: (icon: string) => void; onColor?: (color: string) => void }) {
  return (
    <Popover trigger="click" placement="bottomLeft" content={<div style={{ width: 264, maxWidth: "calc(100vw - 72px)" }}>
      {onColor && <Flex align="center" justify="space-between" gap={12} style={{ marginBottom: 12 }}>
        <span>Color</span>
        <ColorPicker aria-label="Color" value={color} disabledAlpha showText onChangeComplete={(value) => onColor(value.toHexString().toUpperCase())} presets={[{ label: "Colors", colors: colors ?? [] }]} />
      </Flex>}
      <FinanceIconPicker value={icon} color={color} onChange={onIcon} />
    </div>}>
      <Button aria-label={onColor ? "Change icon and color" : "Change icon"} style={{ paddingInline: 8, flex: "none" }}><CategoryBadge category={{ color, icon }} /><DownOutlined style={{ fontSize: 10 }} /></Button>
    </Popover>
  );
}
