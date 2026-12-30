"use client";

import { ShieldCheck } from "lucide-react";
import { cn } from "cn";
import { useT } from "@/lib/i18n";

/** On every page and the login, so this is never mistaken for the client app. */
export function PlatformLabel({ className }: { className?: string }) {
  const t = useT();
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", className)}>
      <ShieldCheck className="size-3.5" />
      {t("common.platformAdmin")}
    </span>
  );
}
