"use client";

import { Button } from "@/components/ui/button";
import { setLang, useLang, useT } from "@/lib/i18n";

export function LanguageSwitch() {
  const lang = useLang();
  const t = useT();
  return (
    <Button variant="ghost" size="sm" onClick={() => setLang(lang === "km" ? "en" : "km")}>
      {t("common.language")}
    </Button>
  );
}
