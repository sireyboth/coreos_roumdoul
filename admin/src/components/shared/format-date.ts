import type { Lang } from "@/lib/i18n";

/** "1 Sep 2026" in Cambodia's time, Khmer month names with Western digits. */
export function formatDate(iso: string | null, lang: Lang): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(lang === "km" ? "km" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "Asia/Phnom_Penh",
  }).format(new Date(iso));
}

/** The date and the time of day, in Cambodia's time. */
export function formatDateTime(iso: string | null, lang: Lang): string {
  if (!iso) return "—";
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Phnom_Penh" }).format(new Date(iso));
  return `${formatDate(iso, lang)}, ${time}`;
}
