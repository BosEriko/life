"use client";

import type { HTMLAttributes } from "react";
import { theme } from "antd";
import { Tip } from "@/components/tip";

export const METER_HEIGHT = 10;

export type MeterFill = { ratio: number; background?: string; opacity?: number; minWidth?: number };
export type MeterMark = { at: number; kind?: "tick" | "target" | "label" | "pin"; title?: string; tip?: string; label?: string; pin?: string };

const LABEL_GAP = 0.18;
const PIN_SIZE = 22;
const PIN_HEIGHT = PIN_SIZE / 2 + PIN_SIZE / Math.SQRT2;

const clamp = (ratio: number) => Math.min(1, Math.max(0, ratio));
const percent = (ratio: number) => `${clamp(ratio) * 100}%`;

export function MeterBar({ fills, marks = [], solid = false, color, ...rest }: { fills: MeterFill[]; marks?: MeterMark[]; solid?: boolean; color?: string } & HTMLAttributes<HTMLDivElement>) {
  const { token } = theme.useToken();
  const ink = solid ? "currentColor" : token.colorText;
  const { style, ...attributes } = rest;
  const labels = marks.filter((mark) => mark.label).sort((a, b) => a.at - b.at).reduceRight<MeterMark[]>((kept, mark) => (kept.length === 0 || clamp(kept[0].at) - clamp(mark.at) >= LABEL_GAP ? [mark, ...kept] : kept), []);
  const bar = (
    <div {...(labels.length ? {} : attributes)} style={{ position: "relative", height: METER_HEIGHT, borderRadius: 999, background: solid ? "rgba(0, 0, 0, 0.22)" : token.colorFillSecondary, ...(labels.length ? {} : style) }}>
      {fills.map((fill, index) => (
        <div key={index} style={{ position: "absolute", insetBlock: 0, left: 0, width: percent(fill.ratio), minWidth: fill.ratio > 0 ? fill.minWidth : 0, borderRadius: 999, background: fill.background ?? (solid ? "currentColor" : color), opacity: fill.opacity }} />
      ))}
      {marks.filter((mark) => mark.kind !== "label").map((mark, index) => {
        if (mark.kind === "pin") {
          const pin = (
            <span key={index} title={mark.title} style={{ position: "absolute", zIndex: 1, top: -5 - PIN_HEIGHT, left: `calc(${percent(mark.at)} - ${PIN_SIZE / 2}px)`, width: PIN_SIZE, height: PIN_HEIGHT, cursor: mark.tip ? "help" : undefined }}>
              <span aria-hidden style={{ position: "absolute", top: 0, left: 0, width: PIN_SIZE, height: PIN_SIZE, borderRadius: "50% 50% 50% 0", transform: "rotate(-45deg)", background: "#ffffff", boxShadow: "0 1px 4px rgba(0, 0, 0, 0.45)" }} />
              <span style={{ position: "absolute", top: 0, left: 0, width: PIN_SIZE, height: PIN_SIZE, display: "flex", alignItems: "center", justifyContent: "center", color: "#1f1f1f", fontSize: 11, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{mark.pin}</span>
            </span>
          );
          return mark.tip ? <Tip key={index} title={mark.tip}>{pin}</Tip> : pin;
        }
        const target = mark.kind === "target";
        const line = (
          <span key={index} title={mark.title} style={{ position: "absolute", top: target ? -6 : -3, bottom: target ? -6 : -3, left: `calc(${percent(mark.at)} - ${target ? 2 : 1}px)`, width: target ? 4 : 2, borderRadius: target ? 2 : 1, background: ink, opacity: target || !solid ? 1 : 0.6, boxShadow: target ? "0 0 0 2px rgba(0, 0, 0, 0.35)" : undefined, cursor: mark.tip ? "help" : undefined }} />
        );
        return mark.tip ? <Tip key={index} title={mark.tip}>{line}</Tip> : line;
      })}
    </div>
  );
  if (!labels.length) return bar;
  return (
    <div {...attributes} style={style}>
      {bar}
      <div aria-hidden style={{ position: "relative", height: 18, marginTop: 6, fontSize: 12, opacity: 0.9 }}>
        {labels.map((mark, index) => {
          const at = clamp(mark.at);
          return <span key={index} style={{ position: "absolute", left: percent(at), transform: `translateX(${at > 0.9 ? "-100%" : at < 0.1 ? "0" : "-50%"})`, whiteSpace: "nowrap" }}>{mark.label}</span>;
        })}
      </div>
    </div>
  );
}
