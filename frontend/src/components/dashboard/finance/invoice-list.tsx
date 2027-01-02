"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, ReceiptText, Search } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { ExcelActions } from "@/components/dashboard/excel/excel-actions";
import { InvoiceActions } from "@/components/dashboard/finance/invoice-actions";
import { InvoiceDialog } from "@/components/dashboard/finance/invoice-dialog";
import { InvoiceDrawer } from "@/components/dashboard/finance/invoice-drawer";
import { InvoiceStatusBadge, Pager, SELECT_CLASS, useSettled } from "@/components/dashboard/finance/shared";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type InvoiceRow } from "@/lib/api";
import { exportInvoices, invoiceImport } from "@/lib/excel/specs/finance";
import { money, nameOf, shortDate } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TABS = ["all", "draft", "issued", "partly_paid", "overdue", "paid", "cancelled"] as const;

/** Every invoice, with the window for writing a new one. `adding`: start with that window open. */
export function InvoiceList({ adding: startAdding = false }: { adding?: boolean }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { me } = useMe();
  const canWrite = me?.permissions.includes("invoices.manage") ?? false;
  // Imported invoices arrive issued.
  const canImport = canWrite && (me?.permissions.includes("invoices.issue") ?? false);

  const [tab, setTab] = useState<(typeof TABS)[number]>("all");
  const [filters, setFilters] = useState({ type: "", currency: "", from: "", to: "" });
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<number | null>(null);
  const [adding, setAdding] = useState(startAdding);
  const search = useSettled(text.trim());

  const showing = { ...filters, search, status: tab === "all" ? "" : tab };
  const { data, error, reload } = useApi(
    () => api.finance.invoices.list({ ...showing, page }),
    [tab, filters, search, page],
    { keepPrevious: true },
  );

  function filter(changes: Partial<typeof filters>) {
    setFilters((now) => ({ ...now, ...changes }));
    setPage(1);
  }

  const columns: DataTableColumn<InvoiceRow>[] = [
    {
      id: "number",
      header: t("finance.word.invoice"),
      primary: true,
      cell: (invoice) => (
        <>
          {/* The row opens the drawer on a click; the button lets a keyboard do the same. */}
          <button type="button" className="rounded font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
            {invoice.number ?? t("finance.invoices.noNumber")}
          </button>
          <p className="text-xs font-normal text-muted-foreground">{[t(`finance.type.${invoice.type}`), invoice.branch].filter(Boolean).join(" · ")}</p>
        </>
      ),
    },
    { id: "customer", header: t("finance.word.customer"), cell: (invoice) => nameOf(lang, invoice.customer) },
    { id: "status", header: t("common.field.status"), cell: (invoice) => <InvoiceStatusBadge status={invoice.status} overdue={invoice.is_overdue} /> },
    { id: "issue", header: t("finance.word.issueDate"), className: "tabular-nums", cell: (invoice) => shortDate(invoice.issue_date) },
    { id: "due", header: t("finance.word.dueDate"), className: "tabular-nums", cell: (invoice) => shortDate(invoice.due_date) },
    { id: "total", header: t("finance.word.total"), className: "text-right tabular-nums", cell: (invoice) => <span className="font-medium">{money(invoice.total, invoice.currency)}</span> },
    { id: "balance", header: t("finance.word.balance"), className: "text-right tabular-nums", cell: (invoice) => (invoice.status === "draft" ? "–" : money(invoice.balance, invoice.currency)) },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader
          title={t("finance.invoices.title")}
          description={t("finance.invoices.description")}
          action={
            <div className="flex flex-wrap gap-2">
              <ExcelActions onExport={() => exportInvoices(showing)} importSpec={canImport ? invoiceImport : undefined} onImported={reload} />
              {canWrite && (
                <Button onClick={() => setAdding(true)}>
                  <Plus className="size-4" />
                  {t("finance.invoices.add")}
                </Button>
              )}
            </div>
          }
        />

        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => {
                setTab(id);
                setPage(1);
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                tab === id ? "border-primary/40 bg-primary/10 font-medium text-primary" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {id === "all" ? t("finance.word.allStatuses") : t(`finance.status.${id}`)}
              <span className="tabular-nums">{data?.counts[id] ?? ""}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              value={text}
              placeholder={t("finance.invoices.search")}
              aria-label={t("common.action.search")}
              onChange={(e) => {
                setText(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select aria-label={t("common.field.type")} className={SELECT_CLASS} value={filters.type} onChange={(e) => filter({ type: e.target.value })}>
            <option value="">{t("finance.overview.allTypes")}</option>
            <option value="vat">{t("finance.type.vat")}</option>
            <option value="commercial">{t("finance.type.commercial")}</option>
          </select>
          <select aria-label={t("common.field.currency")} className={SELECT_CLASS} value={filters.currency} onChange={(e) => filter({ currency: e.target.value })}>
            <option value="">USD + KHR</option>
            <option value="USD">USD</option>
            <option value="KHR">KHR</option>
          </select>
          <Input type="date" className="w-auto" aria-label={t("common.field.from")} value={filters.from} onChange={(e) => filter({ from: e.target.value })} />
          <Input type="date" className="w-auto" aria-label={t("common.field.to")} value={filters.to} onChange={(e) => filter({ to: e.target.value })} />
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        <DataTable
          serverPaged
          data={error ? [] : (data?.data ?? null)}
          getRowId={(invoice) => invoice.id}
          columns={columns}
          onRowClick={(invoice) => setViewing(invoice.id)}
          emptyState={{ icon: ReceiptText, title: t("finance.invoices.emptyTitle"), description: t("finance.invoices.emptyDescription") }}
          rowActions={(invoice) => <InvoiceActions compact invoice={invoice} onChanged={reload} />}
        />
        <Pager page={page} pages={data?.last_page ?? 1} onChange={setPage} />
      </div>
      {viewing !== null && <InvoiceDrawer key={viewing} id={viewing} onClose={() => setViewing(null)} onChanged={reload} />}
      {adding && canWrite && (
        <InvoiceDialog
          onClose={() => {
            setAdding(false);
            if (startAdding) router.replace("/dashboard/finance/invoices");
          }}
          onSaved={reload}
        />
      )}
    </div>
  );
}
