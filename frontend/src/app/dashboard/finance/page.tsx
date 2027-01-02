"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartCard } from "@/components/dashboard/charts/chart-card";
import { TrendChart } from "@/components/dashboard/charts/charts";
import { StatTile } from "@/components/dashboard/charts/stat-tile";
import { FinanceReportMenu } from "@/components/dashboard/finance/report-menu";
import { InvoiceDrawer } from "@/components/dashboard/finance/invoice-drawer";
import { InvoiceStatusBadge, SELECT_CLASS } from "@/components/dashboard/finance/shared";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type FinanceOverview, type InvoiceFilter } from "@/lib/api";
import { bothNames, money, nameOf, shortDate } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";

const STATUSES = ["draft", "issued", "partly_paid", "paid", "overdue", "cancelled"] as const;

export default function FinanceOverviewPage() {
  const t = useT();
  const { me } = useMe();
  // Empty = the server's own default: this month, in the company's usual currency.
  const [filters, setFilters] = useState({ from: "", to: "", currency: "", customer_id: "", type: "", status: "" as InvoiceFilter | "" });
  const set = (changes: Partial<typeof filters>) => setFilters((now) => ({ ...now, ...changes }));
  const { data, error, reload } = useApi(() => api.finance.overview(filters), [filters], { keepPrevious: true });
  const customer = data?.customers.find((c) => String(c.id) === filters.customer_id);

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader title={t("finance.overview.title")} description={t("finance.overview.description")} action={<FinanceReportMenu filters={filters} customer={customer && bothNames(customer)} />} />

        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t("common.field.currency")} className={SELECT_CLASS} value={filters.currency || (data?.currency ?? "USD")} onChange={(e) => set({ currency: e.target.value })}>
            <option value="USD">USD</option>
            <option value="KHR">KHR</option>
          </select>
          <Input type="date" className="w-auto" aria-label={t("common.field.from")} value={filters.from || (data?.from ?? "")} max={filters.to || data?.to} onChange={(e) => set({ from: e.target.value, to: filters.to || (data?.to ?? "") })} />
          <Input type="date" className="w-auto" aria-label={t("common.field.to")} value={filters.to || (data?.to ?? "")} min={filters.from || data?.from} onChange={(e) => set({ to: e.target.value, from: filters.from || (data?.from ?? "") })} />
          <SearchableSelect
            className="h-9"
            ariaLabel={t("finance.word.customer")}
            placeholder={t("finance.overview.allCustomers")}
            options={(data?.customers ?? []).map((c) => ({ value: String(c.id), label: bothNames(c) }))}
            value={filters.customer_id}
            onChange={(customer_id) => set({ customer_id })}
          />
          <select aria-label={t("common.field.type")} className={SELECT_CLASS} value={filters.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">{t("finance.overview.allTypes")}</option>
            <option value="vat">{t("finance.type.vat")}</option>
            <option value="commercial">{t("finance.type.commercial")}</option>
          </select>
          <select aria-label={t("common.field.status")} className={SELECT_CLASS} value={filters.status} onChange={(e) => set({ status: e.target.value as InvoiceFilter | "" })}>
            <option value="">{t("finance.overview.allStatuses")}</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`finance.status.${status}`)}
              </option>
            ))}
          </select>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {!data && !error && <Skeleton className="h-96 w-full rounded-xl" />}
        {data && <Overview data={data} showRecent={me?.permissions.includes("invoices.view") ?? false} onChanged={reload} />}
      </div>
    </div>
  );
}

function Overview({ data, showRecent, onChanged }: { data: FinanceOverview; showRecent: boolean; onChanged: () => void }) {
  const t = useT();
  const format = (value: number | string) => money(value, data.currency);
  const compact = (value: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={t("finance.overview.invoiced")} value={format(data.invoiced)} hint={t("finance.overview.invoicedHint")} />
        <StatTile label={t("finance.overview.received")} value={format(data.received)} hint={Number(data.withheld) ? t("finance.overview.withheld", { amount: format(data.withheld) }) : t("finance.overview.receivedHint")} />
        <StatTile label={t("finance.overview.outstanding")} value={format(data.outstanding)} hint={t("finance.overview.outstandingHint")} />
        <StatTile label={t("finance.overview.overdue")} value={format(data.overdue)} hint={t("finance.overview.overdueHint", { n: data.overdue_count })} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <ChartCard title={t("finance.overview.months")} description={t("finance.overview.monthsHint")}>
          <TrendChart
            data={data.months.map((m) => ({ month: `${m.month.slice(5)}/${m.month.slice(0, 4)}`, invoiced: Number(m.invoiced), received: Number(m.received) }))}
            xKey="month"
            series={[
              { key: "invoiced", label: t("finance.overview.invoiced") },
              { key: "received", label: t("finance.overview.received") },
            ]}
            format={format}
            compact={compact}
          />
        </ChartCard>
        <Card>
          <CardHeader>
            <CardTitle>{t("finance.overview.byStatus")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col divide-y divide-border text-sm">
              {STATUSES.map((status) => (
                <div key={status} className="flex justify-between py-2">
                  <dt className="text-muted-foreground">{t(`finance.status.${status}`)}</dt>
                  <dd className="font-semibold tabular-nums">{data.counts[status]}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
      {showRecent && <RecentInvoices onChanged={onChanged} />}
    </>
  );
}

function RecentInvoices({ onChanged }: { onChanged: () => void }) {
  const t = useT();
  const lang = useLang();
  const { data, reload } = useApi(() => api.finance.invoices.list({ per_page: 6 }), [], { keepPrevious: true });
  const [viewing, setViewing] = useState<number | null>(null);
  if (!data?.data.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("finance.overview.recent")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-border text-sm">
          {data.data.map((invoice) => (
            <li key={invoice.id}>
              <button type="button" onClick={() => setViewing(invoice.id)} className="flex w-full flex-wrap text-left items-center gap-x-4 gap-y-1 rounded-md py-2.5 hover:bg-muted/50">
                <span className="min-w-32 font-medium">{invoice.number ?? t("finance.invoices.noNumber")}</span>
                <span className="min-w-0 flex-1 truncate">{nameOf(lang, invoice.customer)}</span>
                <span className="text-muted-foreground tabular-nums">{shortDate(invoice.issue_date)}</span>
                <InvoiceStatusBadge invoice={invoice} />
                <span className="min-w-24 text-right font-medium tabular-nums">{money(invoice.total, invoice.currency)}</span>
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
      {viewing !== null && (
        <InvoiceDrawer
          key={viewing}
          id={viewing}
          onClose={() => setViewing(null)}
          onChanged={() => {
            reload();
            onChanged();
          }}
        />
      )}
    </Card>
  );
}
