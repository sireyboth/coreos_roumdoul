"use client";

import { useState } from "react";
import { Banknote, Search } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExcelActions } from "@/components/dashboard/excel/excel-actions";
import { InvoiceDrawer } from "@/components/dashboard/finance/invoice-drawer";
import { Pager, SELECT_CLASS, useSettled } from "@/components/dashboard/finance/shared";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { EmptyState } from "@/components/dashboard/shared/empty-state";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { exportPayments, paymentImport } from "@/lib/excel/specs/finance";
import { money, nameOf, shortDate } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";

export default function PaymentsPage() {
  const t = useT();
  const lang = useLang();
  const { me } = useMe();
  // The import looks each invoice up by its number.
  const canImport = ["invoice_payments.manage", "invoices.view"].every((right) => me?.permissions.includes(right));
  const [filters, setFilters] = useState({ method: "", from: "", to: "" });
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<number | null>(null);
  const search = useSettled(text.trim());
  const { data, error, reload } = useApi(() => api.finance.payments.list({ ...filters, search, page }), [filters, search, page], { keepPrevious: true });

  function filter(changes: Partial<typeof filters>) {
    setFilters((now) => ({ ...now, ...changes }));
    setPage(1);
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader title={t("finance.payments.title")} description={t("finance.payments.description")} action={<ExcelActions onExport={() => exportPayments({ ...filters, search })} importSpec={canImport ? paymentImport : undefined} onImported={reload} />} />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              value={text}
              placeholder={t("finance.payments.search")}
              aria-label={t("common.action.search")}
              onChange={(e) => {
                setText(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select aria-label={t("finance.word.method")} className={SELECT_CLASS} value={filters.method} onChange={(e) => filter({ method: e.target.value })}>
            <option value="">{t("finance.payments.allMethods")}</option>
            {(["cash", "bank_transfer", "khqr"] as const).map((method) => (
              <option key={method} value={method}>
                {t(`finance.method.${method}`)}
              </option>
            ))}
          </select>
          <Input type="date" className="w-auto" aria-label={t("common.field.from")} value={filters.from} onChange={(e) => filter({ from: e.target.value })} />
          <Input type="date" className="w-auto" aria-label={t("common.field.to")} value={filters.to} onChange={(e) => filter({ to: e.target.value })} />
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {!data && !error && <Skeleton className="h-72 w-full rounded-xl" />}
        {data && data.data.length === 0 && <EmptyState icon={Banknote} title={t("finance.payments.emptyTitle")} description={t("finance.payments.emptyDescription")} />}
        {data && data.data.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("finance.word.paidOn")}</TableHead>
                <TableHead>{t("finance.word.invoice")}</TableHead>
                <TableHead>{t("finance.word.customer")}</TableHead>
                <TableHead>{t("finance.word.method")}</TableHead>
                <TableHead>{t("finance.word.receivedBy")}</TableHead>
                <TableHead className="text-right">{t("common.field.amount")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="tabular-nums">{shortDate(payment.paid_on)}</TableCell>
                  <TableCell>
                    <button type="button" onClick={() => setViewing(payment.invoice.id)} className="font-medium hover:underline">
                      {payment.invoice.number}
                    </button>
                  </TableCell>
                  <TableCell>{nameOf(lang, payment.invoice.customer)}</TableCell>
                  <TableCell>
                    {t(`finance.method.${payment.method}`)}
                    {payment.reference && <p className="text-xs text-muted-foreground">{payment.reference}</p>}
                  </TableCell>
                  <TableCell>{payment.received_by}</TableCell>
                  <TableCell className="text-right">
                    <span className="font-medium tabular-nums">{money(payment.amount, payment.currency)}</span>
                    {(payment.reverses_id || payment.is_reversed) && (
                      <p>
                        <Badge variant={payment.reverses_id ? "outline" : "warning"}>{t(payment.reverses_id ? "finance.detail.reversalBadge" : "finance.detail.reversedBadge")}</Badge>
                      </p>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pager page={page} pages={data?.last_page ?? 1} onChange={setPage} />
      </div>
      {viewing !== null && <InvoiceDrawer key={viewing} id={viewing} onClose={() => setViewing(null)} onChanged={reload} />}
    </div>
  );
}
