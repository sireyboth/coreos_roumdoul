"use client";

import Link from "next/link";
import { formatDate } from "@/components/shared/format-date";
import { Badge } from "@/components/ui/badge";
import type { Finding, FindingItem, FindingKey } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";

/** Where each finding is dealt with. */
const HREF: Record<FindingKey, (item: FindingItem) => string> = {
  trials_ending: (item) => `/companies/${item.company?.id}`,
  expired_active: (item) => `/subscriptions/${item.company?.id}`,
  no_plan: (item) => `/subscriptions/${item.company?.id}`,
  plan_limit: (item) => `/subscriptions/${item.company?.id}`,
  overdue_invoices: () => "/billing",
  exchange_rate: () => "/exchange-rates",
};

export function FindingCard({ finding }: { finding: Finding }) {
  const t = useT();
  const lang = useLang();

  const facts = (item: FindingItem) => {
    if (finding.key === "plan_limit") return t(`dashboard.${item.resource!}`, { used: item.used!, limit: item.limit! });
    if (finding.key === "overdue_invoices") return `${item.number} · USD ${item.amount} · ${formatDate(item.date!, lang)}`;
    return item.date ? formatDate(item.date, lang) : "";
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{t(`dashboard.${finding.key}`)}</h2>
        <Badge>{finding.total}</Badge>
      </div>
      <ul className="mt-2 divide-y divide-border text-sm">
        {finding.items.map((item, index) => (
          <li key={index} className="flex items-baseline justify-between gap-3 py-2">
            <Link href={HREF[finding.key](item)} className="min-w-0 truncate text-primary hover:underline">
              {item.company?.name ?? t("dashboard.addRate", { month: item.month ?? "" })}
            </Link>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{facts(item)}</span>
          </li>
        ))}
      </ul>
      {finding.total > finding.items.length && (
        <p className="text-xs text-muted-foreground">{t("dashboard.more", { count: finding.total - finding.items.length })}</p>
      )}
    </section>
  );
}
