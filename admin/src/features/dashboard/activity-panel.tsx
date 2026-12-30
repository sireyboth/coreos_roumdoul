"use client";

import { formatDateTime } from "@/components/shared/format-date";
import type { AuditLog } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { Panel } from "./panel";

export function ActivityPanel({ activity }: { activity: AuditLog[] }) {
  const t = useT();
  const lang = useLang();

  return (
    <Panel title={t("dashboard.activity")} href="/audit-logs">
      {activity.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noData")}</p>}
      <ul className="-my-2 divide-y divide-border text-sm">
        {activity.map((log) => (
          <li key={log.id} className="py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-medium">{log.subject ?? log.company?.name ?? "—"}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatDateTime(log.at, lang)}</span>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {log.event} · {log.actor ?? t("auditLogs.system")}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
