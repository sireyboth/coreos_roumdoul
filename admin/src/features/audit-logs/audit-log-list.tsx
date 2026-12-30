"use client";

import { Fragment, useCallback, useState } from "react";
import { formatDateTime } from "@/components/shared/format-date";
import { LoadState } from "@/components/shared/load-state";
import { Pagination } from "@/components/shared/pagination";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { AuditLogEntry } from "./audit-log-entry";

export function AuditLogList() {
  const t = useT();
  const lang = useLang();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const firstPage = useCallback(() => setPage(1), []);
  const event = useTypedSearch(firstPage);
  const company = useTypedSearch(firstPage);
  const load = useCallback(() => api.auditLogs.list({ event: event.search, company: company.search, page }), [event.search, company.search, page]);
  const { data, error } = useLoad(load);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("auditLogs.title")}</h1>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input className="sm:max-w-xs" value={event.typed} onChange={(e) => event.setTyped(e.target.value)} placeholder={t("auditLogs.event")} aria-label={t("auditLogs.event")} />
        <Input className="sm:max-w-xs" value={company.typed} onChange={(e) => company.setTyped(e.target.value)} placeholder={t("auditLogs.company")} aria-label={t("auditLogs.company")} />
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : data.data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("auditLogs.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("auditLogs.when")}</TableHead>
              <TableHead>{t("auditLogs.companyColumn")}</TableHead>
              <TableHead>{t("auditLogs.what")}</TableHead>
              <TableHead>{t("auditLogs.record")}</TableHead>
              <TableHead>{t("auditLogs.by")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((log) => (
              <Fragment key={log.id}>
                <TableRow>
                  <TableCell>{formatDateTime(log.at, lang)}</TableCell>
                  <TableCell>{log.company?.name ?? t("auditLogs.platform")}</TableCell>
                  <TableCell className="font-mono text-xs">{log.event}</TableCell>
                  <TableCell>{log.subject ?? log.subject_type ?? "—"}</TableCell>
                  <TableCell>
                    {log.actor ?? t("auditLogs.system")}
                    {log.actor_is_platform && <span className="block text-xs text-primary">{t("auditLogs.platformTeam")}</span>}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" aria-expanded={open === log.id} onClick={() => setOpen(open === log.id ? null : log.id)}>
                      {open === log.id ? t("auditLogs.hide") : t("auditLogs.details")}
                    </Button>
                  </TableCell>
                </TableRow>
                {open === log.id && (
                  <TableRow>
                    <TableCell colSpan={6} className="whitespace-normal">
                      <AuditLogEntry id={log.id} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      )}

      {data && <Pagination page={data.current_page} lastPage={data.last_page} onChange={setPage} />}
    </div>
  );
}
