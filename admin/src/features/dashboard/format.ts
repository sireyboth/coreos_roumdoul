import type { Lang } from "@/lib/i18n";

/** "1253.5" as "USD 1,253.50". The API sends exact text; this only adds the separators. */
export const formatMoney = (amount: string | number, currency: string) =>
  `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "2026-12" as "Dec", or "Dec 2026" with the year. */
export function formatMonth(month: string, lang: Lang, withYear = false): string {
  return new Intl.DateTimeFormat(lang === "km" ? "km" : "en-GB", {
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}
