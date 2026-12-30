// Admin text only. One file per area in en/ and km/; keys read "area.key".
import { useCallback, useSyncExternalStore } from "react";
import { en, type Dictionary } from "./en";
import { km } from "./km";

export type Lang = "km" | "en";
export type TKey = { [A in keyof Dictionary]: `${A}.${keyof Dictionary[A] & string}` }[keyof Dictionary];

const DICTIONARIES: Record<Lang, Dictionary> = { en, km };
const KEY = "coreos_platform_admin_lang";
const EVENT = "platform-lang-change";

export function currentLang(): Lang {
  try {
    return localStorage.getItem(KEY) === "km" ? "km" : "en";
  } catch {
    return "en";
  }
}

export function setLang(lang: Lang) {
  localStorage.setItem(KEY, lang);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export const useLang = () => useSyncExternalStore(subscribe, currentLang, () => "en" as const);

export function translate(lang: Lang, key: TKey, vars: Record<string, string | number> = {}): string {
  const [area, name] = key.split(".") as [keyof Dictionary, string];
  const text = (DICTIONARIES[lang][area] as Record<string, string>)[name];
  return text.replace(/\{(\w+)\}/g, (_, v: string) => String(vars[v] ?? `{${v}}`));
}

export function useT() {
  const lang = useLang();
  return useCallback((key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}
