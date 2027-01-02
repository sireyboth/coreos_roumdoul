"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  Calculator,
  ChevronRight,
  CircleUserRound,
  Clock,
  Contact,
  LogOut,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  ShoppingCart,
  UserCog,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { canSee, homeFor, NAV_GROUPS, navLink, type NavGroup, type NavGroupId } from "@/components/dashboard/layout/nav";
import { EmployeeAvatar } from "@/components/dashboard/employees/employee-avatar";
import { useMe } from "@/contexts/me-context";
import { useDeviceSetting } from "@/hooks/use-device-setting";
import { pageLabel, useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/*
 * The menu, in two levels: a dark rail with the areas (Attendance, Leave, Payroll...)
 * and, beside it, the pages of one area. On a computer the pages can be closed so only
 * the rail stays (the choice is kept on this device). The phone drawer always shows both.
 */

// Labels come from t(`sidebar.module.${key}`).
const MODULES: Record<string, LucideIcon> = {
  attendance: Clock,
  hr: UserCog,
  payroll: Calculator,
  finance: ReceiptText,
  pos: ShoppingCart,
  inventory: Warehouse,
  crm: Contact,
  accounting: Calculator,
};

const MODULE_KEYS = ["attendance", "hr", "payroll", "finance", "pos", "inventory", "crm", "accounting"] as const;
type ModuleKey = (typeof MODULE_KEYS)[number];
const isModuleKey = (key: string): key is ModuleKey => (MODULE_KEYS as readonly string[]).includes(key);

// Kept on this device.
const COLLAPSED_KEY = "sidebar.collapsed";
const MODULES_OPEN_KEY = "sidebar.modulesOpen";

/** The areas this person can open, and which area and page they are on now. */
function useMenu() {
  const pathname = usePathname();
  const { me } = useMe();

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => me && canSee(item, me)),
  })).filter((group) => group.items.length > 0);

  // Only the closest match is lit: on /payroll/settings that's Payroll Settings, not Pay Runs too.
  // Corrections etc. live under a nav item's URL, so they keep their parent lit.
  const matches = (href: string) => (href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  const activeHref = groups
    .flatMap((g) => g.items)
    .filter((item) => matches(item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const currentGroup = groups.find((g) => g.items.some((item) => item.href === activeHref));

  return { pathname, groups, activeHref, currentGroup };
}

/** The rail: one button per area. An area with a single page (Overview) goes straight to it. */
function AreaRail({
  groups,
  shownId,
  currentId,
  onShow,
  onNavigate,
}: {
  groups: NavGroup[];
  shownId?: NavGroupId;
  currentId?: NavGroupId;
  onShow: (id: NavGroupId) => void;
  onNavigate?: () => void;
}) {
  const t = useT();

  return (
    <nav aria-label={t("sidebar.mainMenu")} className="flex flex-col gap-1">
      {groups.map((group) => {
        const Icon = group.icon;
        const shown = group.id === shownId;
        const current = group.id === currentId;
        const className = cn(
          "relative flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-center text-[11px] font-medium leading-tight transition-colors",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-rail-active-foreground",
          shown ? "bg-rail-active text-rail-active-foreground" : "text-rail-foreground/80 hover:bg-white/8 hover:text-rail-foreground",
        );
        const content = (
          <>
            <Icon className="size-5 shrink-0" strokeWidth={1.75} />
            <span className="max-w-full break-words">{t(`sidebar.group.${group.id}`)}</span>
            {/* Looking at another area's pages: a dot still marks the area you are in. */}
            {current && !shown && <span aria-hidden className="absolute right-2 top-2 size-1.5 rounded-full bg-rail-active-foreground" />}
          </>
        );

        return group.items.length === 1 ? (
          <Link
            key={group.id}
            href={navLink(group.items[0].href)}
            onClick={onNavigate}
            aria-current={current ? "page" : undefined}
            className={className}
          >
            {content}
          </Link>
        ) : (
          <button key={group.id} type="button" onClick={() => onShow(group.id)} aria-pressed={shown} data-current={current || undefined} className={className}>
            {content}
          </button>
        );
      })}
    </nav>
  );
}

/** The pages of the area picked in the rail. */
function AreaPages({ group, activeHref, onNavigate }: { group: NavGroup; activeHref?: string; onNavigate?: () => void }) {
  const t = useT();
  const lang = useLang();

  return (
    <nav aria-label={t(`sidebar.group.${group.id}`)} className="flex flex-col gap-1">
      {group.items.map((item) => {
        const active = item.href === activeHref;
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={navLink(item.href)}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              // min-h, not a fixed height, so a long Khmer name can wrap.
              "flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm leading-snug transition-colors",
              active ? "bg-brand/12 font-semibold text-menu-active" : "font-medium text-ink-muted hover:bg-ink/5 hover:text-ink",
            )}
          >
            <Icon className="size-4.5 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0">{pageLabel(lang, item.href, item.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Which modules the company has, folded away by default: it's for reference, not for moving around. */
function ModulesList() {
  const { me } = useMe();
  const t = useT();
  const [open, setOpen] = useDeviceSetting(MODULES_OPEN_KEY, false);
  if (!me) return null;

  const modules = Object.entries(me.modules);
  const onCount = modules.filter(([, enabled]) => enabled).length;

  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted transition-colors hover:text-ink"
      >
        <ChevronRight className={cn("size-3 shrink-0 transition-transform duration-200", open && "rotate-90")} />
        <span className="min-w-0 flex-1 truncate">{t("sidebar.modules")}</span>
        <span className="flex items-center gap-1 text-[10px] font-medium normal-case tracking-normal text-ink-muted">
          <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
          {t("sidebar.modulesOn", { n: onCount })}
        </span>
      </button>
      {open &&
        modules.map(([key, enabled]) => {
          const Icon = MODULES[key] ?? Lock;

          return (
            <div key={key} className="flex items-center justify-between rounded-md py-1 pl-6 pr-3 text-[13px]">
              <span className={cn("flex items-center gap-2.5", enabled ? "text-ink" : "text-ink-muted/60")}>
                <Icon className="size-3.5 shrink-0" />
                {isModuleKey(key) ? t(`sidebar.module.${key}`) : key}
              </span>
              {enabled ? (
                <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70" />
              ) : (
                <Lock className="size-3 shrink-0 text-ink-muted/50" />
              )}
            </div>
          );
        })}
    </div>
  );
}

/**
 * A scrolling column of the menu (the rail, or the pages beside it):
 * - a thin scrollbar that only shows while the pointer is over the menu;
 * - a soft fade at the top or bottom edge while there is more to scroll that way;
 * - scrolling stops at the ends instead of moving the page behind;
 * - the current page is scrolled into view when you arrive on it (or open the pages again).
 */
function SidebarScroll({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ above: false, below: false });

  // Worked out whenever the box or its content changes size (a group folds, the window
  // resizes) and on every scroll. The observer also runs once as soon as it starts.
  useEffect(() => {
    const box = scrollRef.current;
    const content = contentRef.current;
    if (!box || !content) return;
    const measure = () =>
      setMore({ above: box.scrollTop > 1, below: box.scrollTop + box.clientHeight < box.scrollHeight - 1 });
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(content);
    box.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", measure);
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.querySelector('[aria-current="page"], [data-current]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  const edge = (on: boolean) => (on ? "transparent" : "black");

  return (
    <div
      ref={scrollRef}
      className={cn(
        "min-h-0 flex-1 scroll-py-6 overflow-y-auto overflow-x-hidden overscroll-contain",
        "[scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:color-mix(in_oklch,var(--color-brand)_45%,transparent)_transparent]",
      )}
      style={{
        maskImage: `linear-gradient(to bottom, ${edge(more.above)}, black 20px, black calc(100% - 20px), ${edge(more.below)})`,
      }}
    >
      <div ref={contentRef} className="flex flex-col gap-4">
        {children}
      </div>
    </div>
  );
}

/**
 * `collapsed` and `onToggleCollapsed` come only from the computer sidebar;
 * the phone drawer leaves them out and always shows the full menu.
 */
export function SidebarContent({
  onNavigate,
  collapsed = false,
  onToggleCollapsed,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const { me, logout } = useMe();
  const t = useT();
  const { pathname, groups, activeHref, currentGroup } = useMenu();
  // The area being looked at. It only counts on the page it was picked on: after moving
  // to a page (from the menu or anywhere else) the menu follows that page's own area.
  const [picked, setPicked] = useState<{ id: NavGroupId; on: string } | null>(null);
  const shown = (picked?.on === pathname && groups.find((g) => g.id === picked.id)) || currentGroup || groups[0];

  const showArea = (id: NavGroupId) => {
    setPicked({ id, on: pathname });
    if (collapsed) onToggleCollapsed?.();
  };

  const initials = me?.user.name
    ?.split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const toggleLabel = collapsed ? t("sidebar.expand") : t("sidebar.collapse");
  const toggle = (className: string) =>
    onToggleCollapsed && (
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={toggleLabel}
        title={toggleLabel}
        className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors", className)}
      >
        {collapsed ? <PanelLeftOpen className="size-4" strokeWidth={1.75} /> : <PanelLeftClose className="size-4" strokeWidth={1.75} />}
      </button>
    );

  return (
    <div className="flex h-full">
      {/* Level 1: the areas. Fixed width, so it stays put while the pages open and close. */}
      <div className="flex h-full w-[84px] shrink-0 flex-col gap-3 bg-rail px-1.5 py-4 text-rail-foreground">
        <div className="flex flex-col items-center gap-2">
          <Link href={me ? homeFor(me) : "/dashboard"} onClick={onNavigate} title="Business OS" aria-label="Business OS">
            <span className="flex size-10 items-center justify-center rounded-xl bg-rail-active text-rail-active-foreground">
              <Boxes className="size-5" strokeWidth={1.75} />
            </span>
          </Link>
          {collapsed && toggle("text-rail-foreground/70 hover:bg-white/8 hover:text-rail-foreground")}
        </div>

        <SidebarScroll>
          <AreaRail groups={groups} shownId={shown?.id} currentId={currentGroup?.id} onShow={showArea} onNavigate={onNavigate} />
        </SidebarScroll>

        <div className="flex flex-col items-center gap-1.5 border-t border-white/10 pt-3">
          <Link
            href="/dashboard/profile"
            onClick={onNavigate}
            title={me?.user.name}
            aria-label={me?.user.name}
            className={cn("rounded-full p-0.5 ring-rail-active-foreground transition-shadow hover:ring-2", pathname === "/dashboard/profile" && "ring-2")}
          >
            {me?.employee?.photo_url ? (
              <EmployeeAvatar name={me.user.name} photoUrl={me.employee.photo_url} className="size-8" />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-full bg-rail-active text-xs font-semibold text-rail-active-foreground">
                {initials || <CircleUserRound className="size-4" />}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={logout}
            aria-label={t("sidebar.signOut")}
            title={t("sidebar.signOut")}
            className="flex size-8 items-center justify-center rounded-lg text-rail-foreground/70 transition-colors hover:bg-red-400/15 hover:text-red-300"
          >
            <LogOut className="size-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Level 2: the pages of the area picked on the left. */}
      {!collapsed && (
        <div className="flex h-full min-w-0 flex-1 flex-col gap-4 bg-menu-panel px-3 py-4 text-ink">
          <div className="flex items-start gap-2 pl-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-ink-muted">{me?.company?.name ?? t("sidebar.workspace")}</p>
              {shown && <p className="text-base font-semibold leading-snug">{t(`sidebar.group.${shown.id}`)}</p>}
            </div>
            {toggle("text-ink-muted hover:bg-ink/5 hover:text-ink")}
          </div>

          <SidebarScroll>{shown && <AreaPages group={shown} activeHref={activeHref} onNavigate={onNavigate} />}</SidebarScroll>

          <ModulesList />

          <Link href="/dashboard/profile" onClick={onNavigate} className="border-t border-ink/10 px-2.5 pt-3 transition-colors hover:text-menu-active">
            <p className="truncate text-sm font-medium">{me?.user.name}</p>
            <p className="truncate text-xs capitalize text-ink-muted">{me?.roles[0] ?? t("sidebar.member")}</p>
          </Link>
        </div>
      )}
    </div>
  );
}

/** The computer sidebar: areas and pages (288px) or the areas only (84px + its border), remembered on this device. */
export function Sidebar() {
  const [collapsed, setCollapsed] = useDeviceSetting(COLLAPSED_KEY, false);

  return (
    <aside
      className={cn(
        "h-full shrink-0 overflow-hidden border-r border-sidebar-border bg-menu-panel transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-[85px]" : "w-72",
      )}
    >
      <SidebarContent collapsed={collapsed} onToggleCollapsed={() => setCollapsed(!collapsed)} />
    </aside>
  );
}
