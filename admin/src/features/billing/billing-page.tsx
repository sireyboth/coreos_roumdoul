"use client";

import { useCallback, useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { LoadState } from "@/components/shared/load-state";
import { Pagination } from "@/components/shared/pagination";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { api, INVOICE_STATUSES, type Invoice, type InvoiceStatus } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { CloseInvoiceForm } from "./close-invoice-form";
import { InvoiceForm } from "./invoice-form";
import { InvoiceTable } from "./invoice-table";

/** What the form above the list is doing. */
export type InvoiceTask = { kind: "issue" } | { kind: "pay" | "void"; invoice: Invoice };

export function BillingPage() {
  const t = useT();
  const canManage = useCan(PERMISSIONS.billingManage);
  const [status, setStatus] = useState<InvoiceStatus | "">("");
  const [page, setPage] = useState(1);
  const firstPage = useCallback(() => setPage(1), []);
  const { typed, setTyped, search } = useTypedSearch(firstPage);
  const [task, setTask] = useState<InvoiceTask | null>(null);
  const [version, setVersion] = useState(0);
  // `version` makes a new `load` after a change, so the list and totals are read again.
  const load = useCallback(() => api.billing.list({ search, status, page }), [search, status, page, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, error } = useLoad(load);

  const done = () => {
    setTask(null);
    setVersion((value) => value + 1);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("billing.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("billing.intro")}</p>
        </div>
        {canManage && <Button onClick={() => setTask({ kind: "issue" })}>{t("billing.add")}</Button>}
      </div>

      {task?.kind === "issue" && <InvoiceForm onDone={done} onCancel={() => setTask(null)} />}
      {task && task.kind !== "issue" && (
        <CloseInvoiceForm key={`${task.kind}-${task.invoice.id}`} kind={task.kind} invoice={task.invoice} onDone={done} onCancel={() => setTask(null)} />
      )}

      {data && (
        <div className="flex flex-wrap gap-3">
          {(["open", "overdue"] as const).map((total) => (
            <div key={total} className="rounded-xl border border-border bg-card px-4 py-3">
              <p className="text-xs text-muted-foreground">{t(`billing.total_${total}`)}</p>
              <p className="text-xl font-semibold tabular-nums">
                {data.totals.currency} {data.totals[total]}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input className="sm:max-w-xs" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("billing.search")} aria-label={t("billing.search")} />
        <Select
          value={status}
          aria-label={t("billing.status")}
          onChange={(e) => {
            setStatus(e.target.value as InvoiceStatus | "");
            setPage(1);
          }}
        >
          <option value="">{t("billing.allStatuses")}</option>
          {INVOICE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`billing.${value}`)}
            </option>
          ))}
        </Select>
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : data.invoices.data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("billing.empty")}</p>
      ) : (
        <InvoiceTable rows={data.invoices.data} onTask={canManage ? setTask : undefined} />
      )}

      {data && <Pagination page={data.invoices.current_page} lastPage={data.invoices.last_page} onChange={setPage} />}
    </div>
  );
}
