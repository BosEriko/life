import {
  AppstoreOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  FundOutlined,
  HeartOutlined,
  HistoryOutlined,
  IdcardOutlined,
  InteractionOutlined,
  MedicineBoxOutlined,
  ProjectOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  UnorderedListOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import type { CSSProperties, ComponentType } from "react";
import { ChefHatIcon } from "@/components/chef-hat-icon";
import type { Accent } from "@/lib/accents";
import type { NavId } from "@/lib/nav-order";

export type NavItem = {
  id: NavId;
  key: string;
  label: string;
  accent: Accent;
  Icon: ComponentType<{ style?: CSSProperties }>;
};

export const NAV: NavItem[] = [
  { id: "health", key: "/health/dashboard", label: "Health", accent: "habits", Icon: HeartOutlined },
  { id: "journal", key: "/journal/notes", label: "Journal", accent: "notes", Icon: FileTextOutlined },
  { id: "finance", key: "/finance/dashboard", label: "Finance", accent: "water", Icon: WalletOutlined },
  { id: "food", key: "/food/dashboard", label: "Food", accent: "sodium", Icon: ChefHatIcon },
];

export type SubmenuTab = {
  href: string;
  label: string;
  Icon: ComponentType<{ style?: CSSProperties }>;
};

export const SUBMENUS: Record<string, { label: string; tabs: SubmenuTab[] }> = {
  health: {
    label: "Health",
    tabs: [
      { href: "/health/dashboard", label: "Dashboard", Icon: DashboardOutlined },
      { href: "/health/database", label: "Database", Icon: DatabaseOutlined },
      { href: "/health/records", label: "Records", Icon: UnorderedListOutlined },
    ],
  },
  finance: {
    label: "Finance",
    tabs: [
      { href: "/finance/dashboard", label: "Dashboard", Icon: DashboardOutlined },
      { href: "/finance/accounts", label: "Accounts", Icon: WalletOutlined },
      { href: "/finance/records", label: "Records", Icon: UnorderedListOutlined },
      { href: "/finance/budgets", label: "Budgets", Icon: FundOutlined },
      { href: "/finance/debts", label: "Debts", Icon: InteractionOutlined },
    ],
  },
  food: {
    label: "Food",
    tabs: [
      { href: "/food/dashboard", label: "Dashboard", Icon: DashboardOutlined },
      { href: "/food/planner", label: "Meal planner", Icon: CalendarOutlined },
      { href: "/food/saved", label: "Saved", Icon: HeartOutlined },
      { href: "/food/history", label: "History", Icon: HistoryOutlined },
    ],
  },
  journal: {
    label: "Journal",
    tabs: [
      { href: "/journal/notes", label: "Notes", Icon: FileTextOutlined },
      { href: "/journal/tasks", label: "Tasks", Icon: ScheduleOutlined },
      { href: "/journal/todo", label: "To-do", Icon: CheckSquareOutlined },
      { href: "/journal/board", label: "Board", Icon: ProjectOutlined },
    ],
  },
};

export const PROFILE_SUBMENU: { label: string; tabs: SubmenuTab[] } = {
  label: "Profile",
  tabs: [
    { href: "/personal/details", label: "Personal", Icon: IdcardOutlined },
    { href: "/personal/medical", label: "Medical", Icon: MedicineBoxOutlined },
    { href: "/personal/finance", label: "Finance", Icon: WalletOutlined },
    { href: "/personal/app", label: "App", Icon: AppstoreOutlined },
    { href: "/personal/data", label: "Data & account", Icon: SafetyCertificateOutlined },
  ],
};

export function submenuFor(pathname: string) {
  return SUBMENUS[pathname.split("/")[1]] as { label: string; tabs: SubmenuTab[] } | undefined;
}
