import type { Currency, TwoNames } from "@/lib/api";
import type { Lang } from "@/lib/i18n";

/** "1234.50" → "$1,234.50" or "1,235 ៛". For showing only: the server has already done the maths. */
export function money(value: string | number, currency: Currency): string {
  const amount = Number(value);
  const digits = currency === "KHR" ? 0 : 2;
  const text = Math.abs(amount).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${amount < 0 ? "-" : ""}${currency === "KHR" ? `${text} ៛` : `$${text}`}`;
}

/** "2027-03-10" → "10/03/2027", as printed on the invoice. */
export const shortDate = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** The name in the language on screen, or the one it has. */
export function nameOf(lang: Lang, from: TwoNames): string {
  return (lang === "km" ? from.name_km || from.name_en : from.name_en || from.name_km) ?? "";
}

/** Both names, so a search finds either. */
export const bothNames = (from: TwoNames) => [from.name_en, from.name_km].filter(Boolean).join(" · ");

/** One per form: lets the server recognise the same request sent twice. */
export const newClientKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
