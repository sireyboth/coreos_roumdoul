"use client";

import { useCallback } from "react";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** What one entry changed. */
export function AuditLogEntry({ id }: { id: number }) {
  const t = useT();
  const load = useCallback(() => api.auditLogs.get(id), [id]);
  const { data, error } = useLoad(load);

  if (!data) return <LoadState error={error} />;

  return (
    <div className="space-y-2 text-sm">
      {data.reason && (
        <p>
          {t("auditLogs.reason")}: {data.reason}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {(
          [
            [t("auditLogs.before"), data.before],
            [t("auditLogs.after"), data.after],
          ] as const
        ).map(([label, values]) => (
          <div key={label}>
            <p className="text-xs font-semibold text-muted-foreground uppercase">{label}</p>
            <pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap">
              {values ? JSON.stringify(values, null, 2) : "—"}
            </pre>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {[data.ip_address && `${t("auditLogs.ip")}: ${data.ip_address}`, data.request_id && t("common.reference", { id: data.request_id })].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}
