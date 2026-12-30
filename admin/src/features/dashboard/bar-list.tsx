"use client";

import { useT } from "@/lib/i18n";

export type Bar = { label: string; value: number; shown: string; color?: string };

/** Amounts compared as horizontal bars, each with its name and figure. */
export function BarList({ bars }: { bars: Bar[] }) {
  const t = useT();
  const max = Math.max(...bars.map((bar) => bar.value), 1);

  if (bars.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noData")}</p>;

  return (
    <ul className="flex flex-1 flex-col justify-around gap-4">
      {bars.map((bar) => (
        <li key={bar.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{bar.label}</span>
            <span className="shrink-0 font-medium tabular-nums">{bar.shown}</span>
          </div>
          <div className="h-2.5 rounded-r-sm bg-muted">
            <div className="h-full rounded-r-sm" style={{ width: `${(bar.value / max) * 100}%`, background: bar.color ?? "var(--chart-1)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
