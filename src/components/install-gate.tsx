"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Button, Flex, theme, Typography } from "antd";
import { AppstoreOutlined, CheckCircleFilled, CompassOutlined, DownloadOutlined, ExpandOutlined, ExportOutlined, MoreOutlined, PlusSquareOutlined, ThunderboltOutlined, WifiOutlined } from "@ant-design/icons";
import { Icon } from "@/components/icon";
import { GATE_ATTRIBUTE, INSTALL_CHANGE, installEvent, justInstalled, needsInstallGate, platform, takeInstallEvent } from "@/lib/install-gate";

type Mode = "none" | "prompt" | "installed" | "ios" | "android" | "in-app" | "other";

function readMode(pathname: string): Mode {
  if (!needsInstallGate(pathname)) return "none";
  if (justInstalled()) return "installed";
  if (installEvent()) return "prompt";
  return platform();
}

function subscribe(onChange: () => void) {
  const media = matchMedia("(display-mode: standalone)");
  window.addEventListener(INSTALL_CHANGE, onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(INSTALL_CHANGE, onChange);
    media.removeEventListener("change", onChange);
  };
}

const BRAND = "#316342";
const BRAND_DEEP = "#1f4429";

type Step = { icon: React.ReactNode; text: React.ReactNode };

function StepList({ steps }: { steps: Step[] }) {
  const { token } = theme.useToken();
  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
      {steps.map((step, index) => (
        <li key={index} className="landing-hero-in" style={{ "--reveal-delay": `${240 + index * 90}ms`, display: "flex", alignItems: "center", gap: 14, padding: "10px 4px", textAlign: "left" } as React.CSSProperties}>
          <span aria-hidden style={{ position: "relative", flexShrink: 0, width: 44, height: 44, borderRadius: 14, display: "inline-flex", alignItems: "center", justifyContent: "center", background: token.colorPrimaryBg, color: token.colorPrimary, fontSize: 19 }}>
            {step.icon}
            <span style={{ position: "absolute", top: -6, left: -6, width: 20, height: 20, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", background: token.colorPrimary, color: token.colorTextLightSolid, fontSize: 11, fontWeight: 700, boxShadow: `0 0 0 2px ${token.colorBgContainer}` }}>{index + 1}</span>
          </span>
          <span style={{ fontSize: 15, lineHeight: 1.45, minWidth: 0 }}>{step.text}</span>
        </li>
      ))}
    </ol>
  );
}

export function InstallGate() {
  const pathname = usePathname();
  const mode = useSyncExternalStore(subscribe, () => readMode(pathname), () => "none" as Mode);
  const { token } = theme.useToken();

  useEffect(() => {
    const root = document.documentElement;
    if (mode === "none") root.removeAttribute(GATE_ATTRIBUTE);
    else root.setAttribute(GATE_ATTRIBUTE, "");
  }, [mode]);

  if (mode === "none") return null;

  async function install() {
    const event = takeInstallEvent();
    if (!event) return;
    try {
      await event.prompt();
    } catch {
      return;
    }
  }

  const steps: Partial<Record<Mode, Step[]>> = {
    ios: [
      { icon: <ExportOutlined />, text: <>Tap <strong>Share</strong> in Safari. It may be under the <strong>⋯</strong> button.</> },
      { icon: <PlusSquareOutlined />, text: <>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</> },
      { icon: <AppstoreOutlined />, text: <>Open <strong>Life Tracker</strong> from your home screen.</> },
    ],
    android: [
      { icon: <MoreOutlined />, text: <>Tap the <strong>⋮ menu</strong> in your browser.</> },
      { icon: <DownloadOutlined />, text: <>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</> },
      { icon: <AppstoreOutlined />, text: <>Open <strong>Life Tracker</strong> from your home screen. Already installed? Open it from there.</> },
    ],
    other: [
      { icon: <MoreOutlined />, text: <>Open your browser&apos;s <strong>menu</strong>.</> },
      { icon: <DownloadOutlined />, text: <>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</> },
      { icon: <AppstoreOutlined />, text: <>Open <strong>Life Tracker</strong> from your home screen.</> },
    ],
  };

  const sheet = mode === "prompt" ? (
    <Flex vertical gap={12}>
      <Button type="primary" size="large" block icon={<DownloadOutlined />} onClick={install} style={{ height: 52, fontWeight: 700, fontSize: 16, borderRadius: 14 }}>Install Life Tracker</Button>
      <Typography.Text type="secondary" style={{ fontSize: 13, textAlign: "center" }}>Free, takes a few seconds, and no app store needed.</Typography.Text>
    </Flex>
  ) : mode === "installed" ? (
    <Flex vertical align="center" gap={10} style={{ textAlign: "center", padding: "4px 0" }}>
      <CheckCircleFilled style={{ fontSize: 36, color: token.colorSuccess }} />
      <Typography.Text strong style={{ fontSize: 17 }}>You&apos;re all set</Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 14 }}>Close this tab and open <strong>Life Tracker</strong> from your home screen.</Typography.Text>
    </Flex>
  ) : mode === "in-app" ? (
    <Flex vertical align="center" gap={10} style={{ textAlign: "center", padding: "4px 0" }}>
      <CompassOutlined style={{ fontSize: 32, color: token.colorPrimary }} />
      <Typography.Text strong style={{ fontSize: 17 }}>Open in your browser first</Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 14 }}>This app&apos;s built-in browser can&apos;t install Life Tracker. Open this page in <strong>Safari</strong> or <strong>Chrome</strong>, usually from the <strong>⋯</strong> menu.</Typography.Text>
    </Flex>
  ) : (
    <>
      <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 6 }}>Add it in 3 steps</Typography.Text>
      <StepList steps={steps[mode] ?? []} />
    </>
  );

  return createPortal(
    <div className="install-gate" role="dialog" aria-modal="true" aria-labelledby="install-gate-title"
      style={{ position: "fixed", inset: 0, zIndex: 3000, overflowX: "hidden", overflowY: "auto", overscrollBehavior: "none", display: "flex", flexDirection: "column", color: "#ffffff", background: `radial-gradient(90% 55% at 50% 0%, rgba(255, 255, 255, 0.16), transparent 70%), linear-gradient(170deg, ${BRAND} 0%, ${BRAND_DEEP} 100%)` }}>
      <Icon name="brand" style={{ position: "absolute", right: -70, top: "18%", fontSize: 320, opacity: 0.06, margin: 0, color: "#ffffff", pointerEvents: "none" }} />
      <Flex vertical align="center" justify="center" gap={18} className="landing-hero-in" style={{ position: "relative", flex: 1, padding: "max(40px, calc(env(safe-area-inset-top) + 24px)) 24px 28px", textAlign: "center" }}>
        <div style={{ position: "relative" }}>
          <span aria-hidden style={{ position: "absolute", inset: -18, borderRadius: 40, background: "rgba(255, 255, 255, 0.12)", filter: "blur(18px)" }} />
          <Image src="/icon-192.png" alt="" width={96} height={96} priority style={{ position: "relative", display: "block", borderRadius: 24, boxShadow: "0 18px 40px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(255, 255, 255, 0.18)" }} />
        </div>
        <div style={{ maxWidth: 360 }}>
          <Typography.Title id="install-gate-title" level={1} style={{ color: "#ffffff", fontSize: 28, fontWeight: 800, lineHeight: 1.2, margin: "6px 0 10px" }}>Life Tracker lives on your home screen</Typography.Title>
          <Typography.Paragraph style={{ color: "#ffffff", opacity: 0.86, fontSize: 15, lineHeight: 1.6, margin: 0 }}>Install it once, then open it with a tap, like any other app.</Typography.Paragraph>
        </div>
        <Flex gap={8} wrap justify="center">
          {[{ icon: <ExpandOutlined />, label: "Full screen" }, { icon: <WifiOutlined />, label: "Works offline" }, { icon: <ThunderboltOutlined />, label: "One tap away" }].map((item) => (
            <span key={item.label} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, background: "rgba(255, 255, 255, 0.12)", border: "1px solid rgba(255, 255, 255, 0.18)", fontSize: 13, fontWeight: 600 }}>{item.icon}{item.label}</span>
          ))}
        </Flex>
      </Flex>
      <div className="landing-hero-in" style={{ "--reveal-delay": "120ms", position: "relative", width: "100%", maxWidth: 480, margin: "0 auto", padding: "22px 22px max(24px, calc(env(safe-area-inset-bottom) + 16px))", borderRadius: "28px 28px 0 0", background: token.colorBgContainer, color: token.colorText, boxShadow: "0 -12px 40px rgba(0, 0, 0, 0.18)" } as React.CSSProperties}>
        <span aria-hidden style={{ display: "block", width: 40, height: 4, borderRadius: 2, background: token.colorFill, margin: "-8px auto 16px" }} />
        {sheet}
      </div>
    </div>,
    document.body,
  );
}
