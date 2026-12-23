// Khmer and English. Wraps the app (src/app/_layout.tsx); screens read text with useT():
//
//   const t = useT();
//   t('home.next', { slot: 'check out', time: '17:00' })
//
// The chosen language is kept on the phone and also sent to the server (Accept-Language),
// so the server's own messages ("You're 350 m from…") come back in the same language.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { setLanguage } from '@/lib/api/client';
import { getItem, setItem } from '@/lib/storage';

import { en, type Dictionary } from './en';
import { km } from './km';

export type Lang = 'en' | 'km';

const DICTIONARIES: Record<Lang, Dictionary> = { en, km };
const LANG_KEY = 'business_os_lang';

/** Every key in the dictionary as a dotted path: "home.next", "leave.status.pending", … */
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];
export type TKey = Paths<Dictionary>;
export type TFunction = (key: TKey, vars?: Record<string, string | number>) => string;

function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  // Walk "a.b.c" through the nested objects; fall back to English, then to the key itself.
  const find = (dict: unknown) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);
  const text = find(DICTIONARIES[lang]) ?? find(en);
  if (typeof text !== 'string') return key;
  return vars ? text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match)) : text;
}

type I18n = { lang: Lang; setLang: (lang: Lang) => void; t: TFunction };

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  // Load the saved choice once. Until it arrives, English shows (a split second at most).
  useEffect(() => {
    getItem(LANG_KEY).then((saved) => {
      if (saved === 'en' || saved === 'km') {
        setLanguage(saved);
        setLangState(saved);
      }
    });
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLanguage(next);
    setLangState(next);
    void setItem(LANG_KEY, next);
  }, []);

  const t = useCallback<TFunction>((key, vars) => translate(lang, key, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useT must be used inside <I18nProvider>');
  return value;
}

export const useT = () => useI18n().t;
export const useLang = () => useI18n().lang;
export const useSetLang = () => useI18n().setLang;
