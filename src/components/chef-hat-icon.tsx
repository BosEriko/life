"use client";

import type { CSSProperties } from "react";
import Icon from "@ant-design/icons";

function ChefHatSvg() {
  return (
    <svg width="1em" height="1em" viewBox="1.5 1.5 21 21" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z" />
      <path d="M6 17h12" />
    </svg>
  );
}

export function ChefHatIcon({ style }: { style?: CSSProperties }) {
  return <Icon component={ChefHatSvg} style={style} aria-hidden />;
}
