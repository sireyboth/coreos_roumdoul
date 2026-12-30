"use client";

import { Building2 } from "lucide-react";
import { useEffect } from "react";
import { useT } from "@/lib/i18n";

/** Stays on screen on every company page: which company is open must never be in doubt. */
export function CompanyBanner({ id, name, code, children }: { id: number; name: string; code: string | null; children?: React.ReactNode }) {
  const t = useT();

  // The browser tab names the company too.
  useEffect(() => {
    document.title = `${name} · CoreOS Platform Admin`;
  }, [name]);

  return (
    <div className="sticky top-0 z-10 flex items-center gap-3 rounded-xl border-2 border-primary bg-accent px-4 py-3">
      <Building2 className="size-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-primary uppercase">{t("common.viewing")}</p>
        <h1 className="truncate text-xl font-semibold">
          {name}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{code ?? `#${id}`}</span>
        </h1>
      </div>
      {children}
    </div>
  );
}
