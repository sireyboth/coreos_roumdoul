"use client";

import Link from "next/link";
import { ArrowLeftRight, ChevronDown, CircleCheck, Clock, Gauge, Layers, ReceiptText, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { useCallback } from "react";
import { formatDate } from "@/components/shared/format-date";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { api, type Finding, type FindingItem, type FindingKey } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { formatMoney } from "./format";
import { Panel } from "./panel";

const URGENT = "bg-destructive/10 text-destructive";
const SOON = "bg-warning/15 text-warning";
const INFO = "bg-info/12 text-info";

/** How each finding looks, and where it is dealt with. */
const KINDS: Record<FindingKey, { icon: typeof Clock; tint: string; href: (item: FindingItem) => string }> = {
  trials_ending: { icon: Clock, tint: SOON, href: (item) => `/companies/${item.company?.id}` },
  expired_active: { icon: TriangleAlert, tint: URGENT, href: (item) => `/subscriptions/${item.company?.id}` },
  no_plan: { icon: Layers, tint: SOON, href: (item) => `/subscriptions/${item.company?.id}` },
  plan_limit: { icon: Gauge, tint: INFO, href: (item) => `/subscriptions/${item.company?.id}` },
  overdue_invoices: { icon: ReceiptText, tint: URGENT, href: () => "/billing" },
  exchange_rate: { icon: ArrowLeftRight, tint: SOON, href: () => "/exchange-rates" },
};

/** What needs attention. The rules live in the backend. */
export function AttentionPanel({ className }: { className?: string }) {
  const t = useT();
  const load = useCallback(() => api.dashboard.findings(), []);
  const { data, error } = useLoad(load);
  const findings = data?.data.filter((finding) => finding.total > 0);

  return (
    <Panel title={t("dashboard.attention")} className={className}>
      {!findings ? (
        <LoadState error={error} />
      ) : findings.length === 0 ? (
        <p className="flex flex-1 items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <CircleCheck className="size-4 text-primary" />
          {t("dashboard.allClear")}
        </p>
      ) : (
        <div className="-my-2 divide-y divide-border">
          {findings.map((finding) => (
            <FindingRow key={finding.key} finding={finding} />
          ))}
        </div>
      )}
    </Panel>
  );
}

/** Closed, it names the first ones; open, it lists them with links. */
function FindingRow({ finding }: { finding: Finding }) {
  const t = useT();
  const lang = useLang();
  const { icon: Icon, tint, href } = KINDS[finding.key];

  const name = (item: FindingItem) => item.company?.name ?? t("dashboard.addRate", { month: item.month ?? "" });
  const facts = (item: FindingItem) => {
    if (finding.key === "plan_limit") return t(`dashboard.${item.resource!}`, { used: item.used!, limit: item.limit! });
    if (finding.key === "overdue_invoices") return `${formatMoney(item.amount!, "USD")} · ${formatDate(item.date!, lang)}`;
    return item.date ? formatDate(item.date, lang) : "";
  };

  return (
    <details className="group py-2.5">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tint)}>
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{t(`dashboard.${finding.key}`)}</span>
          <span className="block truncate text-xs text-muted-foreground group-open:hidden">
            {[...new Set(finding.items.map(name))].join(", ")}
          </span>
        </span>
        <span className="text-sm font-semibold tabular-nums">{finding.total}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mt-2 space-y-1.5 pl-11 text-sm">
        {finding.items.map((item, index) => (
          <li key={index}>
            <Link href={href(item)} className="block truncate text-primary hover:underline">
              {name(item)}
            </Link>
            <span className="block text-xs text-muted-foreground tabular-nums">{facts(item)}</span>
          </li>
        ))}
        {finding.total > finding.items.length && (
          <li className="text-xs text-muted-foreground">{t("dashboard.more", { count: finding.total - finding.items.length })}</li>
        )}
      </ul>
    </details>
  );
}
