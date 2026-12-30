"use client";

import type { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** What a screen shows while it has no data: loading, or why it failed. */
export function LoadState({ error }: { error?: ApiError }) {
  const t = useT();

  if (!error) return <p className="py-10 text-center text-sm text-muted-foreground">{t("common.loading")}</p>;

  return (
    <div role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
      <p>{error.status === 403 ? t("common.noAccess") : error.message}</p>
      {error.requestId && <p className="mt-1 text-xs">{t("common.reference", { id: error.requestId })}</p>}
    </div>
  );
}
