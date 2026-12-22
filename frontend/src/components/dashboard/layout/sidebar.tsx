"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  Calculator,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  Clock,
  Contact,
  Languages,
  LogOut,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingCart,
  UserCog,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { canSee, homeFor, NAV_GROUPS, navLink, type NavGroupId } from "@/components/dashboard/layout/nav";
import { EmployeeAvatar } from "@/components/dashboard/employees/employee-avatar";
import { LanguageToggle } from "@/components/language-toggle";
import { useMe } from "@/contexts/me-context";
import { useDeviceSetting } from "@/hooks/use-device-setting";
import { pageLabel, setLang, useLang, useT } from "@/lib/i18n";
import { revealFrom } from "@/lib/reveal";
import { cn } from "@/lib/utils";

/*
 * The menu. On a computer it can be minimized to a rail of icons (the choice is
 * kept on this device), and each group folds open or closed. The phone drawer
 * always shows it in full.
 */

// Labels come from t(`sidebar.module.${key}`).
const MODULES: Record<string, LucideIcon> = {
  attendance: Clock,
  hr: UserCog,
  payroll: Calculator,
  pos: ShoppingCart,
  inventory: Warehouse,
  crm: Contact,
  accounting: Calculator,
};

const MODULE_KEYS = ["attendance", "hr", "payroll", "pos", "inventory", "crm", "accounting"] as const;
type ModuleKey = (typeof MODULE_KEYS)[number];
const isModuleKey = (key: string): key is ModuleKey => (MODULE_KEYS as readonly string[]).includes(key);

// Kept on this device. Constants, so the "nothing saved yet" value never changes between renders.
const COLLAPSED_KEY = "sidebar.collapsed";
const FOLDED_KEY = "sidebar.folded";
const MODULES_OPEN_KEY = "sidebar.modulesOpen";
const NOTHING_FOLDED: NavGroupId[] = [];

// The Overview group holds only the Dashboard: it needs no heading to fold.
const HEADLESS_GROUP: NavGroupId = "overview";

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { me } = useMe();
  const t = useT();
  const lang = useLang();
  const [folded, setFolded] = useDeviceSetting(FOLDED_KEY, NOTHING_FOLDED);
  // One highlight that glides to whichever item is hovered. Plain CSS (a moving,
  // transitioned element) instead of an animation library, which would add ~75 KB
  // to every page just for this effect.
  const [pill, setPill] = useState<{ top: number; left: number; width: number; height: number; visible: boolean } | null>(null);

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => me && canSee(item, me)),
  })).filter((group) => group.items.length > 0);

  // Only the closest match is lit: on /payroll/settings that's Payroll Settings, not Pay Runs too.
  const matches = (href: string) => (href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  const activeHref = groups
    .flatMap((g) => g.items)
    .filter((item) => matches(item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const toggleGroup = (id: NavGroupId) => setFolded(folded.includes(id) ? folded.filter((g) => g !== id) : [...folded, id]);

  return (
    <nav className="relative flex flex-col gap-2" onMouseLeave={() => setPill((p) => p && { ...p, visible: false })}>
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-0 top-0 rounded-lg bg-sidebar-accent transition-[transform,height,width,opacity] duration-200 ease-out",
          pill?.visible ? "opacity-100" : "opacity-0",
        )}
        // Items sit indented under their heading, so the pill takes each item's own place and width.
        style={{ height: pill?.height ?? 0, width: pill?.width ?? 0, transform: `translate(${pill?.left ?? 0}px, ${pill?.top ?? 0}px)` }}
      />
      {groups.map((group, index) => {
        // The group of the page you're on never folds away, so where you are always shows.
        const holdsActive = group.items.some((item) => item.href === activeHref);
        const open = collapsed || group.id === HEADLESS_GROUP || holdsActive || !folded.includes(group.id);
        const label = t(`sidebar.group.${group.id}`);
        const headless = group.id === HEADLESS_GROUP;
        const GroupIcon = group.icon;

        return (
          // Groups are split by a thin line, not boxed. Not positioned: the hover pill
          // measures items against the nav.
          <div
            key={group.id}
            role="group"
            aria-label={label}
            className={cn("flex flex-col gap-0.5", index > 0 && "border-t border-sidebar-border pt-2")}
          >
            {!collapsed && !headless && (
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                // The group of the page you're on can't fold: there'd be nothing showing where you are.
                disabled={holdsActive}
                aria-expanded={open}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold uppercase tracking-wide transition-colors disabled:cursor-default",
                  // An outline marks the group you're in.
                  holdsActive
                    ? "text-sidebar-foreground ring-1 ring-inset ring-sidebar-foreground/60"
                    : "text-sidebar-foreground/60 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground",
                )}
              >
                <GroupIcon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {/* Folded: how many pages are inside, so it still says what it holds. */}
                {!open && (
                  <span className="rounded-full bg-sidebar-accent px-1.5 text-[10px] font-medium tabular-nums text-sidebar-foreground/60">
                    {group.items.length}
                  </span>
                )}
                {!holdsActive && <ChevronDown className={cn("size-3.5 shrink-0 text-sidebar-foreground/40 transition-transform duration-200", !open && "-rotate-90")} />}
              </button>
            )}

            {open && (
              // Pages hang off a thin line under their heading (lined up with the heading's icon).
              <div className={cn("flex flex-col gap-0.5", !collapsed && !headless && "ml-4.25 border-l border-sidebar-border pl-2")}>
              {group.items.map((item) => {
                // Corrections etc. live under a nav item's URL — keep the parent lit.
                const active = item.href === activeHref;
                const Icon = item.icon;
                const name = pageLabel(lang, item.href, item.label);

                return (
                  <Link
                    key={item.href}
                    href={navLink(item.href)}
                    onClick={onNavigate}
                    onMouseEnter={(e) => {
                      const el = e.currentTarget;
                      // The current page already has its own highlight — don't put a second one under it.
                      setPill({ top: el.offsetTop, left: el.offsetLeft, width: el.offsetWidth, height: el.offsetHeight, visible: !active });
                    }}
                    aria-current={active ? "page" : undefined}
                    // Minimized, the name shows on hover and is still read out by screen readers.
                    title={collapsed ? name : undefined}
                    className={cn(
                      "relative rounded-lg py-1.5 text-sm font-medium transition-colors",
                      collapsed ? "flex justify-center px-0" : "px-2.5",
                      // Plain CSS, not an animated element: it has to show the
                      // instant the route changes, with no hover needed.
                      active && "bg-sidebar-primary/12 ring-1 ring-sidebar-primary/30 dark:bg-sidebar-primary/20 dark:ring-sidebar-primary/40",
                    )}
                  >
                    <span
                      className={cn(
                        "relative z-10 flex min-w-0 items-center gap-3 transition-colors",
                        collapsed && "py-0.5",
                        active ? "font-semibold text-sidebar-primary dark:text-white" : "text-sidebar-foreground/75",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", !active && "text-sidebar-foreground/55")} />
                      <span className={cn(collapsed ? "sr-only" : "min-w-0 leading-snug")}>{name}</span>
                    </span>
                  </Link>
                );
              })}
              </div>
            )}
          </div>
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
        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/45 transition-colors hover:text-sidebar-foreground/80"
      >
        <ChevronRight className={cn("size-3 shrink-0 transition-transform duration-200", open && "rotate-90")} />
        <span className="min-w-0 flex-1 truncate">{t("sidebar.modules")}</span>
        <span className="flex items-center gap-1 text-[10px] font-medium normal-case tracking-normal text-sidebar-foreground/55">
          <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
          {t("sidebar.modulesOn", { n: onCount })}
        </span>
      </button>
      {open &&
        modules.map(([key, enabled]) => {
          const Icon = MODULES[key] ?? Lock;

          return (
            <div key={key} className="flex items-center justify-between rounded-md py-1 pl-6 pr-3 text-[13px]">
              <span className={cn("flex items-center gap-2.5", enabled ? "text-sidebar-foreground/75" : "text-sidebar-foreground/30")}>
                <Icon className="size-3.5 shrink-0" />
                {isModuleKey(key) ? t(`sidebar.module.${key}`) : key}
              </span>
              {enabled ? (
                <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70" />
              ) : (
                <Lock className="size-3 shrink-0 text-sidebar-foreground/25" />
              )}
            </div>
          );
        })}
    </div>
  );
}

/**
 * The scrolling middle of the sidebar:
 * - a thin scrollbar that only shows while the pointer is over the menu;
 * - a soft fade at the top or bottom edge while there is more to scroll that way;
 * - scrolling stops at the ends instead of moving the page behind;
 * - the current page is scrolled into view when you arrive on it (or open the menu again).
 */
function SidebarScroll({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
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
    scrollRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname, collapsed]);

  const edge = (on: boolean) => (on ? "transparent" : "black");

  return (
    <div
      ref={scrollRef}
      className={cn(
        "flex-1 overflow-y-auto overflow-x-hidden overscroll-contain",
        "[scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:color-mix(in_oklch,var(--color-sidebar-foreground)_25%,transparent)_transparent]",
        !collapsed && "-mr-2 pr-2",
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

/** Minimized: one button that switches to the other language, showing the one in use. */
function LanguageButton() {
  const lang = useLang();
  const t = useT();

  return (
    <button
      type="button"
      onClick={(event) => revealFrom(event, () => setLang(lang === "km" ? "en" : "km"))}
      title={t("sidebar.language")}
      aria-label={t("sidebar.language")}
      className="flex h-9 w-full flex-col items-center justify-center rounded-lg border border-input bg-background text-[10px] font-semibold text-muted-foreground shadow-xs transition-colors hover:text-foreground"
    >
      <Languages className="size-3.5" aria-hidden />
      {lang === "km" ? "ខ្មែរ" : "EN"}
    </button>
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
  const pathname = usePathname();
  const { me, logout } = useMe();
  const t = useT();

  const initials = me?.user.name
    ?.split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const toggleLabel = collapsed ? t("sidebar.expand") : t("sidebar.collapse");
  const toggle = onToggleCollapsed && (
    <button
      type="button"
      onClick={onToggleCollapsed}
      aria-label={toggleLabel}
      title={toggleLabel}
      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/50 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
    >
      {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
    </button>
  );

  return (
    <div className={cn("flex h-full flex-col gap-4 text-sidebar-foreground", collapsed ? "px-2 py-4" : "p-4")}>
      {/* Brand, with the minimize button beside it (under it when minimized). */}
      <div className={cn("flex items-center gap-2", collapsed && "flex-col")}>
        <Link
          href={me ? homeFor(me) : "/dashboard"}
          onClick={onNavigate}
          title={collapsed ? "Business OS" : undefined}
          className="flex min-w-0 flex-1 items-center gap-2.5 px-1"
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/30">
            <Boxes className="size-4.5" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold tracking-tight">Business OS</p>
              <p className="truncate text-[11px] text-sidebar-foreground/50">{me?.company?.name ?? t("sidebar.workspace")}</p>
            </div>
          )}
        </Link>
        {toggle}
      </div>

      <SidebarScroll collapsed={collapsed}>
        <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />
        {!collapsed && <ModulesList />}
      </SidebarScroll>

      {collapsed ? <LanguageButton /> : <LanguageToggle showIcon className="w-full" />}

      {/* Account: name and role, or only the picture when minimized; sign out beside or under it. */}
      <div
        className={cn(
          "-mt-2 flex items-center gap-1 rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-1.5",
          collapsed && "flex-col",
        )}
      >
        <Link
          href="/dashboard/profile"
          onClick={onNavigate}
          title={collapsed ? me?.user.name : undefined}
          className={cn(
            "flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-sidebar-accent",
            !collapsed && "flex-1",
            pathname === "/dashboard/profile" && "bg-sidebar-accent",
          )}
        >
          {me?.employee?.photo_url ? (
            <EmployeeAvatar name={me.user.name} photoUrl={me.employee.photo_url} className="size-8" />
          ) : (
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-indigo-500 to-fuchsia-500 text-xs font-semibold text-white">
              {initials || <CircleUserRound className="size-4" />}
            </div>
          )}
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{me?.user.name}</p>
              <p className="truncate text-[11px] capitalize text-sidebar-foreground/50">{me?.roles[0] ?? t("sidebar.member")}</p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={logout}
          aria-label={t("sidebar.signOut")}
          title={t("sidebar.signOut")}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/60 transition-colors hover:bg-red-500/10 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-300"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** The computer sidebar: full (256px) or minimized to icons (68px), remembered on this device. */
export function Sidebar() {
  const [collapsed, setCollapsed] = useDeviceSetting(COLLAPSED_KEY, false);

  return (
    <aside
      className={cn(
        "h-full shrink-0 overflow-hidden border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out",
        collapsed ? "w-[68px]" : "w-64",
      )}
    >
      <SidebarContent collapsed={collapsed} onToggleCollapsed={() => setCollapsed(!collapsed)} />
    </aside>
  );
}
