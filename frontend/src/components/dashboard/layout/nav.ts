import {
  Banknote,
  Building2,
  ContactRound,
  Package,
  ReceiptText,
  ChartNoAxesCombined,
  Settings2,
  Cake,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  Clock,
  FileClock,
  HandCoins,
  IdCard,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Network,
  PartyPopper,
  Palette,
  Scale,
  ScrollText,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  User,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  // Full class strings so Tailwind can see them — gradient for the icon tile.
  tone: string;
  permission?: string;
  // Visible with any one of these (used when a page merges two areas, e.g. Employees + Roster).
  anyPermission?: string[];
  module?: string;
  // Reachable from other pages but not listed in the sidebar.
  hidden?: boolean;
};

export type NavGroupId = "overview" | "attendance" | "leave" | "schedules" | "payroll" | "finance" | "people" | "organization" | "access";

export type NavGroup = {
  id: NavGroupId;
  // English fallback; the sidebar shows t(`sidebar.group.${id}`).
  label: string;
  icon: LucideIcon;
  items: NavItem[];
};

/*
 * The groups follow the system's own modules (Attendance, Schedules, Requests,
 * Payroll, Organization, Access), so each one holds pages that belong together:
 * the day-to-day page first, its setup page last. Daily work comes first.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, tone: "from-indigo-500 to-violet-500", permission: "dashboard.view" },
    ],
  },
  {
    id: "attendance",
    label: "Attendance",
    icon: Clock,
    items: [
      { href: "/dashboard/attendance", label: "Attendance", icon: Clock, tone: "from-emerald-500 to-teal-500", permission: "attendance.view", module: "attendance" },
      { href: "/dashboard/ranking", label: "Top Employees", icon: Trophy, tone: "from-amber-500 to-orange-500", permission: "attendance.view", module: "attendance" },
      // How every status looks (report, calendar, attendance list, Excel, PDF) — one place for all of them.
      { href: "/dashboard/attendance/status-codes", label: "Status Codes", icon: Palette, tone: "from-fuchsia-500 to-pink-500", permission: "attendance.manage", module: "attendance" },
    ],
  },
  {
    id: "leave",
    label: "Leave",
    icon: CalendarHeart,
    items: [
      { href: "/dashboard/requests", label: "Leave & Requests", icon: CalendarHeart, tone: "from-violet-500 to-purple-500", permission: "requests.view", module: "attendance" },
      { href: "/dashboard/leave-policy", label: "Leave Policy", icon: Scale, tone: "from-purple-500 to-indigo-500", permission: "leave_policies.manage", module: "attendance" },
    ],
  },
  {
    id: "schedules",
    label: "Schedules",
    icon: CalendarDays,
    items: [
      { href: "/dashboard/calendar", label: "Calendar", icon: CalendarDays, tone: "from-teal-500 to-cyan-500", permission: "schedules.view" },
      { href: "/dashboard/work-schedules", label: "Work Schedules", icon: CalendarClock, tone: "from-amber-500 to-orange-500", permission: "work_schedules.view" },
      { href: "/dashboard/holidays", label: "Holidays", icon: PartyPopper, tone: "from-pink-500 to-rose-500", permission: "holidays.view" },
    ],
  },
  {
    id: "payroll",
    label: "Payroll",
    icon: Wallet,
    items: [
      { href: "/dashboard/payroll", label: "Pay Runs", icon: Wallet, tone: "from-emerald-500 to-green-600", permission: "payroll.view", module: "payroll" },
      { href: "/dashboard/payroll/adjustments", label: "Adjustments", icon: HandCoins, tone: "from-amber-500 to-yellow-500", permission: "payroll.view", module: "payroll" },
      { href: "/dashboard/payroll/settings", label: "Payroll Settings", icon: SlidersHorizontal, tone: "from-slate-500 to-slate-700", permission: "payroll.manage", module: "payroll" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    icon: ReceiptText,
    items: [
      { href: "/dashboard/finance", label: "Finance Overview", icon: ChartNoAxesCombined, tone: "from-sky-500 to-indigo-500", permission: "finance_reports.view", module: "finance" },
      { href: "/dashboard/finance/invoices", label: "Invoices", icon: ReceiptText, tone: "from-indigo-500 to-violet-500", permission: "invoices.view", module: "finance" },
      { href: "/dashboard/finance/payments", label: "Payments", icon: Banknote, tone: "from-emerald-500 to-green-600", permission: "invoice_payments.view", module: "finance" },
      { href: "/dashboard/finance/customers", label: "Customers", icon: ContactRound, tone: "from-cyan-500 to-sky-500", permission: "customers.view", module: "finance" },
      { href: "/dashboard/finance/items", label: "Products & Services", icon: Package, tone: "from-amber-500 to-orange-500", permission: "finance_items.view", module: "finance" },
      { href: "/dashboard/finance/settings", label: "Finance Settings", icon: Settings2, tone: "from-slate-500 to-slate-700", permission: "finance_settings.view", module: "finance" },
    ],
  },
  {
    id: "people",
    label: "People",
    icon: Users,
    items: [
      { href: "/dashboard/employees", label: "Employees", icon: Users, tone: "from-violet-500 to-fuchsia-500", anyPermission: ["employees.view", "schedules.view"] },
      { href: "/dashboard/id-cards", label: "ID Cards", icon: IdCard, tone: "from-rose-500 to-orange-500", permission: "employees.view", module: "id_cards" },
      { href: "/dashboard/birthdays", label: "Birthdays", icon: Cake, tone: "from-pink-500 to-fuchsia-500", permission: "employees.view", module: "birthdays" },
    ],
  },
  {
    id: "organization",
    label: "Organization",
    icon: Network,
    items: [
      { href: "/dashboard/branches", label: "Branches", icon: Building2, tone: "from-cyan-500 to-sky-500", permission: "branches.view" },
      { href: "/dashboard/departments", label: "Departments", icon: Network, tone: "from-blue-500 to-indigo-500", permission: "departments.view" },
      { href: "/dashboard/teams", label: "Teams", icon: UsersRound, tone: "from-teal-500 to-emerald-500", permission: "teams.view" },
      { href: "/dashboard/work-locations", label: "Work Locations", icon: MapPin, tone: "from-lime-500 to-emerald-500", permission: "work_locations.view" },
    ],
  },
  {
    id: "access",
    label: "Access",
    icon: ShieldCheck,
    items: [
      { href: "/dashboard/users", label: "Users", icon: KeyRound, tone: "from-orange-500 to-red-500", permission: "users.view" },
      { href: "/dashboard/roles", label: "Roles", icon: ShieldCheck, tone: "from-fuchsia-500 to-purple-500", permission: "roles.view" },
      { href: "/dashboard/audit", label: "Audit Log", icon: ScrollText, tone: "from-slate-500 to-slate-700", permission: "audit.view" },
      { href: "/dashboard/telegram", label: "Telegram", icon: Send, tone: "from-sky-500 to-blue-500", permission: "company.manage" },
    ],
  },
];

const HIDDEN_ITEMS: NavItem[] = [
  { href: "/dashboard/attendance/corrections", label: "Corrections", icon: FileClock, tone: "from-emerald-500 to-teal-500", hidden: true },
  { href: "/dashboard/profile", label: "Profile", icon: User, tone: "from-indigo-500 to-violet-500", hidden: true },
];

const ALL_ITEMS = [...NAV_GROUPS.flatMap((g) => g.items), ...HIDDEN_ITEMS];

type Access = { permissions: string[]; modules: Record<string, boolean> };

export function canSee(item: NavItem, me: Access): boolean {
  return (
    (!item.permission || me.permissions.includes(item.permission)) &&
    (!item.anyPermission || item.anyPermission.some((p) => me.permissions.includes(p))) &&
    (!item.module || Boolean(me.modules[item.module]))
  );
}

/**
 * The URL a menu link should open. Phones are sent from /dashboard to the
 * app-style home screen (app/dashboard/page.tsx), so a link that names the
 * dashboard asks to stay with ?view=full — otherwise tapping it lands back on Home.
 */
export function navLink(href: string): string {
  return href === "/dashboard" ? "/dashboard?view=full" : href;
}

/**
 * Where someone lands after signing in: the dashboard if their role has it,
 * otherwise the first page they can actually use (an employee's attendance).
 */
export function homeFor(me: Access): string {
  const first = NAV_GROUPS.flatMap((g) => g.items).find((item) => canSee(item, me));
  return first?.href ?? "/dashboard/profile";
}

// Longest matching href wins, so /attendance/corrections beats /attendance.
export function findNavItem(pathname: string): NavItem | undefined {
  return ALL_ITEMS.filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
}
