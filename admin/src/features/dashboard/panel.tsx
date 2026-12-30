"use client";

import Link from "next/link";
import { ChartColumn, Table2 } from "lucide-react";
import { cn } from "cn";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

type Props = {
  title: string;
  note?: string;
  /** Where the whole list is. */
  href?: string;
  /** The chart's figures; adds a button that shows them instead of the chart. */
  table?: { head: string[]; rows: string[][] };
  className?: string;
  children: React.ReactNode;
};

/** One card of the dashboard. */
export function Panel({ title, note, href, table, className, children }: Props) {
  const t = useT();
  const [asTable, setAsTable] = useState(false);
  const Icon = asTable ? ChartColumn : Table2;
  const label = t(asTable ? "dashboard.showChart" : "dashboard.showTable");

  return (
    <section className={cn("flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold">{title}</h2>
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
        </div>
        {table && (
          <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => setAsTable(!asTable)}>
            <Icon />
          </Button>
        )}
        {href && (
          <Link href={href} className="shrink-0 text-xs font-medium text-primary hover:underline">
            {t("dashboard.viewAll")}
          </Link>
        )}
      </div>
      {table && asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {table.head.map((cell, index) => (
                  <th key={cell} className={cn("pb-2 font-medium", index === 0 ? "text-left" : "text-right")}>
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {table.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, index) => (
                    <td key={index} className={cn("py-1.5", index > 0 && "text-right")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
