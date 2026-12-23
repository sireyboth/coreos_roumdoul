"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssistantLauncher } from "@/components/dashboard/layout/ai-assistant";
import { companyStatusLabel } from "@/components/dashboard/layout/account-banner";
import { EmployeeAvatar } from "@/components/dashboard/employees/employee-avatar";
import { HomeButton } from "@/components/dashboard/layout/home-button";
import { findNavItem } from "@/components/dashboard/layout/nav";
import { NotificationBell } from "@/components/dashboard/layout/notification-bell";
import { LanguageSwitchButton, LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { useMe } from "@/contexts/me-context";
import { pageLabel, useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/*
 * The one top bar of the app, on every dashboard page and every screen size. It sticks
 * to the top of the scrolling area, so pages slide under it, and always holds the
 * language and theme switches.
 *
 * Phones: a glass bar that clears the notch (safe-area-inset-top), with 48px round
 * plain icon buttons and a faint fill when pressed. Matched by tag, not data-slot,
 * because a menu trigger (the bell) swaps the button's data-slot for its own.
 * Computers: a 64px frosted bar with where you are on the left.
 */
const PHONE_BUTTONS =
  "max-md:[&_button]:size-12! max-md:[&_button]:rounded-full! max-md:[&_button]:border-0! max-md:[&_button]:bg-transparent! max-md:[&_button]:text-ink! max-md:[&_button]:shadow-none! max-md:[&_button:active]:bg-ink/8! max-md:[&_button_svg]:size-5!";

export function AppHeader({ menuOpen, onToggleMenu }: { menuOpen: boolean; onToggleMenu: () => void }) {
  const { me } = useMe();
  const pathname = usePathname();
  const item = findNavItem(pathname);
  const lang = useLang();
  const t = useT();
  const companyName = me?.company?.name ?? "Business OS";
  const initials = me?.user.name
    ?.split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2",
        "max-md:glass-surface max-md:pt-[max(0.25rem,env(safe-area-inset-top))] max-md:pr-[max(0.25rem,env(safe-area-inset-right))] max-md:pb-1 max-md:pl-[max(1rem,env(safe-area-inset-left))] max-md:text-ink",
        "md:h-16 md:border-b md:border-border md:bg-card/70 md:px-6 md:backdrop-blur-md lg:px-8",
        PHONE_BUTTONS,
      )}
    >
      {/* Left: where you are. */}
      <div className="min-w-0">
        <div className="md:hidden">
          {pathname === "/dashboard/home" ? (
            <p className="truncate text-[15px] font-semibold">{companyName}</p>
          ) : (
            // Every other page gets an obvious way back to the phone home screen.
            <HomeButton />
          )}
        </div>
        <div className="hidden items-center gap-2 text-sm md:flex">
          <span className="truncate text-muted-foreground">{companyName}</span>
          <span className="text-muted-foreground/50">/</span>
          <span className="truncate font-semibold">{pageLabel(lang, item?.href ?? "/dashboard", item?.label ?? "Dashboard")}</span>
        </div>
      </div>

      {/* Right: the same switches on every page; a few extras depend on the screen size. */}
      <div className="flex shrink-0 items-center md:gap-2">
        {me?.company?.status && (
          <span className="mr-2 hidden items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-1 text-xs font-medium capitalize text-success lg:inline-flex">
            <span className="size-1.5 rounded-full bg-success" />
            {companyStatusLabel(lang, me.company.status)}
          </span>
        )}
        {/* Computers have a floating assistant button of their own. */}
        <div className="md:hidden">
          <AssistantLauncher />
        </div>
        <LanguageToggle className="hidden md:flex" />
        <LanguageSwitchButton className="md:hidden" />
        <NotificationBell />
        <ThemeToggle />
        <Button
          variant="outline"
          size="icon"
          onClick={onToggleMenu}
          aria-label={t("app.shell.toggleMenu")}
          className="relative md:hidden"
        >
          <Menu className={cn("size-4 transition-all duration-200", menuOpen ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100")} />
          <X className={cn("absolute size-4 transition-all duration-200", menuOpen ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0")} />
        </Button>
        <Link
          href="/dashboard/profile"
          aria-label={t("app.shell.profile")}
          className="ml-1 hidden size-9 items-center justify-center overflow-hidden rounded-full bg-linear-to-br from-indigo-500 to-fuchsia-500 text-xs font-semibold text-white shadow-md shadow-primary/25 transition-transform hover:scale-105 md:flex"
        >
          {me?.employee?.photo_url ? <EmployeeAvatar name={me.user.name} photoUrl={me.employee.photo_url} className="size-full" /> : initials}
        </Link>
      </div>
    </header>
  );
}
