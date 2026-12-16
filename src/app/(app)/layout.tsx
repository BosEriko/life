"use client";

import type { CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { AppFooter } from "@/components/app-footer";
import { AppTourProvider } from "@/components/app-tour";
import { useAuth } from "@/components/auth-provider";
import { DashboardHeader } from "@/components/dashboard-header";
import { HealthDataProvider } from "@/components/health-data-provider";
import { MobileNav } from "@/components/mobile-nav";
import { ReportDownload } from "@/components/report-download";
import { HomeChecklist } from "@/components/home-checklist";
import { SectionIntro } from "@/components/section-intro";
import { UnitsProvider } from "@/components/units-provider";
import { isRecipePath } from "@/lib/recipes";

const SHELL_STYLE: CSSProperties = { display: "flex", flexDirection: "column", minHeight: "100dvh" };
const MAIN_STYLE: CSSProperties = { flex: 1, width: "100%", maxWidth: 1200, margin: "0 auto", padding: "32px 20px 56px" };

export default function AppLayout({ children }: LayoutProps<"/">) {
  const { user } = useAuth();
  const pathname = usePathname();

  if (!user) {
    if (!isRecipePath(pathname)) return <>{children}</>;
    return (
      <div style={SHELL_STYLE}>
        <DashboardHeader />
        <main className="app-shell" style={MAIN_STYLE}>{children}</main>
        <AppFooter />
      </div>
    );
  }

  return (
    <UnitsProvider>
      <HealthDataProvider>
        <AppTourProvider>
        <div style={SHELL_STYLE}>
          <DashboardHeader />
          <main className="app-shell" style={MAIN_STYLE}>
            <SectionIntro />
            <HomeChecklist />
            <>{children}</>
          </main>
          <ReportDownload />
          <AppFooter />
          <MobileNav />
        </div>
        </AppTourProvider>
      </HealthDataProvider>
    </UnitsProvider>
  );
}
