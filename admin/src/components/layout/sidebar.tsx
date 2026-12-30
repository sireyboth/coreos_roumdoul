"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Blocks, Building2, CreditCard, LayoutDashboard, Layers, ReceiptText, Scale, ScrollText, Users } from "lucide-react";
import { cn } from "cn";
import { useT, type TKey } from "@/lib/i18n";
import { can, PERMISSIONS, type Permission } from "@/lib/permissions";
import type { Admin } from "@/lib/api";
import { PlatformLabel } from "./platform-label";

// Only areas that exist. A new one adds its line here.
const ITEMS: { href: string; label: TKey; icon: typeof Building2; permission?: Permission }[] = [
  { href: "/", label: "dashboard.title", icon: LayoutDashboard },
  { href: "/companies", label: "companies.title", icon: Building2, permission: PERMISSIONS.companiesView },
  { href: "/subscriptions", label: "subscriptions.title", icon: CreditCard, permission: PERMISSIONS.subscriptionsView },
  { href: "/billing", label: "billing.title", icon: ReceiptText, permission: PERMISSIONS.billingView },
  { href: "/plans", label: "plans.title", icon: Layers, permission: PERMISSIONS.plansView },
  { href: "/modules", label: "modules.title", icon: Blocks, permission: PERMISSIONS.modulesView },
  { href: "/tax-rates", label: "taxRates.title", icon: Scale, permission: PERMISSIONS.taxRatesView },
  { href: "/exchange-rates", label: "exchangeRates.title", icon: ArrowLeftRight, permission: PERMISSIONS.exchangeRatesView },
  { href: "/audit-logs", label: "auditLogs.title", icon: ScrollText, permission: PERMISSIONS.auditLogsView },
  { href: "/team", label: "team.title", icon: Users, permission: PERMISSIONS.teamView },
];

export function Sidebar({ admin }: { admin: Admin }) {
  const pathname = usePathname();
  const t = useT();

  return (
    <aside className="flex shrink-0 flex-col gap-4 bg-sidebar p-4 text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-60">
      <div>
        <p className="text-lg font-semibold tracking-tight">CoreOS</p>
        <PlatformLabel className="mt-1 bg-sidebar-active" />
      </div>
      <nav className="flex gap-1 overflow-x-auto md:flex-col">
        {ITEMS.filter((item) => !item.permission || can(admin, item.permission)).map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-sidebar-active/60",
                active && "bg-sidebar-active",
              )}
            >
              <item.icon className="size-4" />
              {t(item.label)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
