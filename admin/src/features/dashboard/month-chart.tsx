"use client";

import { cn } from "cn";
import { useLang } from "@/lib/i18n";
import { formatMonth } from "./format";

export type Series = { label: string; color: string; values: number[] };

type Props = {
  months: string[];
  series: Series[];
  kind: "bars" | "line";
  format: (value: number) => string;
  /** Shown in the tooltip only, under the series. */
  extra?: { label: string; values: number[] };
};

/** Round steps of 1, 2 or 5 (never a fraction), at most five of them. */
function axisTicks(max: number): number[] {
  const rough = Math.max(max, 1) / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, ([1, 2, 5, 10].find((size) => size * power >= rough) ?? 10) * power);
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

/** Months along the bottom: columns side by side, or one line for a running total. */
export function MonthChart({ months, series, kind, format, extra }: Props) {
  const lang = useLang();
  const ticks = axisTicks(Math.max(...series.flatMap((one) => one.values)));
  const top = ticks[ticks.length - 1];
  const height = (value: number) => (value / top) * 100;
  const x = (index: number) => ((index + 0.5) / months.length) * 100;
  const line = kind === "line" ? series[0] : null;
  const points = line?.values.map((value, index) => `${x(index)},${100 - height(value)}`).join(" ");

  return (
    <div className="@container flex flex-1 flex-col">
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {series.map((one) => (
            <li key={one.label} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs" style={{ background: one.color }} />
              {one.label}
            </li>
          ))}
        </ul>
      )}
      <div className="flex min-h-56 flex-1 gap-2 pt-2 pb-6">
        <div className="relative w-9 text-right text-[11px] text-muted-foreground tabular-nums" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${height(tick)}%` }}>
              {tick.toLocaleString("en-US")}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {ticks.map((tick) => (
            <span key={tick} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${height(tick)}%` }} />
          ))}
          {line && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
              <polygon points={`${x(0)},100 ${points} ${x(months.length - 1)},100`} fill={line.color} opacity={0.1} />
              <polyline points={points} fill="none" stroke={line.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <ul className="absolute inset-0 flex">
            {months.map((month, index) => (
              <li
                key={month}
                tabIndex={0}
                aria-label={[formatMonth(month, lang, true), ...series.map((one) => `${one.label} ${format(one.values[index])}`)].join(", ")}
                className="group relative flex flex-1 items-end justify-center gap-0.5 rounded-sm outline-none hover:bg-muted/60 focus-visible:bg-muted/60"
              >
                {line ? (
                  <span
                    className={cn(
                      "absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-card",
                      index < months.length - 1 && "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                    )}
                    style={{ background: line.color, bottom: `${height(line.values[index])}%` }}
                  />
                ) : (
                  series.map((one) => (
                    <span
                      key={one.label}
                      className="w-[34%] max-w-4 rounded-t-sm"
                      style={{ background: one.color, height: `${height(one.values[index])}%` }}
                    />
                  ))
                )}
                <span
                  className={cn(
                    "absolute top-full mt-1.5 text-[11px] whitespace-nowrap text-muted-foreground",
                    // Too many to fit a narrow card: every second one, ending with this month.
                    months.length > 6 && (months.length - 1 - index) % 2 === 1 && "hidden @lg:block",
                  )}
                >
                  {formatMonth(month, lang)}
                </span>
                <div
                  className={cn(
                    "pointer-events-none absolute top-0 z-10 hidden rounded-lg border border-border bg-card px-3 py-2 text-xs whitespace-nowrap shadow-lg group-hover:block group-focus-visible:block",
                    index < months.length / 2 ? "left-full ml-1" : "right-full mr-1",
                  )}
                >
                  <p className="mb-1 font-medium">{formatMonth(month, lang, true)}</p>
                  {[...series, ...(extra ? [{ ...extra, color: "transparent" }] : [])].map((one) => (
                    <p key={one.label} className="flex items-center gap-1.5">
                      <span className="h-0.5 w-3 rounded-full" style={{ background: one.color }} />
                      <span className="text-muted-foreground">{one.label}</span>
                      <span className="ml-auto pl-3 font-semibold tabular-nums">{format(one.values[index])}</span>
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
