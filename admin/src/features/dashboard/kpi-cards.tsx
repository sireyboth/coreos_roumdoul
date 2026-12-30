"use client";

import Link from "next/link";
import { Building2, CircleAlert, HandCoins, ReceiptText, TrendingUp } from "lucide-react";
import { cn } from "cn";
import type { Overview } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { formatMoney } from "./format";

type Card = { key: "mrr" | "collected" | "unpaid" | "companies"; href: string; icon: typeof Building2; tint: string; value: string; note: string; alert?: boolean };

/** The headline figures. Each opens the page it comes from. */
export function KpiCards({ data: { companies, subscriptions, billing } }: { data: Overview }) {
  const t = useT();
  const cards: Card[] = [];

  if (subscriptions) {
    cards.push({
      key: "mrr",
      href: "/subscriptions",
      icon: TrendingUp,
      tint: "bg-primary/10 text-primary",
      value: formatMoney(subscriptions.mrr, subscriptions.currency),
      note: t("dashboard.mrrNote", { count: subscriptions.running }),
    });
  }
  if (billing) {
    const overdue = Number(billing.overdue) > 0;
    cards.push(
      {
        key: "collected",
        href: "/billing",
        icon: HandCoins,
        tint: "bg-success/12 text-success",
        value: formatMoney(billing.collected_this_month, billing.currency),
        note: t("dashboard.collectedNote", { amount: formatMoney(billing.collected_last_month, billing.currency) }),
      },
      {
        key: "unpaid",
        href: "/billing",
        icon: ReceiptText,
        tint: "bg-warning/15 text-warning",
        value: formatMoney(billing.open, billing.currency),
        note: overdue ? t("dashboard.overdueNote", { amount: formatMoney(billing.overdue, billing.currency) }) : t("dashboard.noOverdue"),
        alert: overdue,
      },
    );
  }
  if (companies) {
    cards.push({
      key: "companies",
      href: "/companies",
      icon: Building2,
      tint: "bg-info/12 text-info",
      value: companies.total.toLocaleString("en-US"),
      note: t("dashboard.newNote", { count: companies.new_this_month }),
    });
  }

  if (cards.length === 0) return null;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Link key={card.key} href={card.href} className="rounded-xl border border-border bg-card p-4 shadow-xs transition-shadow hover:shadow-md sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{t(`dashboard.${card.key}`)}</p>
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", card.tint)}>
              <card.icon className="size-4.5" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{card.value}</p>
          <p className={cn("mt-1 flex items-center gap-1 text-xs", card.alert ? "font-medium text-destructive" : "text-muted-foreground")}>
            {card.alert && <CircleAlert className="size-3.5" />}
            {card.note}
          </p>
        </Link>
      ))}
    </div>
  );
}
