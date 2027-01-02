"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoicePreview, ReasonDialog } from "@/components/dashboard/finance/shared";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type Invoice, type Payment } from "@/lib/api";
import { money, nameOf, shortDate } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";

/** One invoice and how it prints, both loaded again by `refresh`. */
export function useInvoice(id: number) {
  const { data: invoice, error, reload } = useApi(() => api.finance.invoices.get(id), [id], { keepPrevious: true });
  const [changes, setChanges] = useState(0);
  // Drawn again after a change: issuing puts the number on it, cancelling stamps it.
  const { data: print } = useApi(() => api.finance.invoices.html(id), [id, changes], { keepPrevious: true });

  function refresh() {
    reload();
    setChanges((n) => n + 1);
  }

  return { invoice, print, error, refresh };
}

/** "Mekong Cafe · VAT invoice · North · Made by Dara" */
export function InvoiceSubtitle({ invoice }: { invoice: Invoice }) {
  const t = useT();
  const lang = useLang();
  return <>{[nameOf(lang, invoice.customer), t(`finance.type.${invoice.type}`), invoice.branch, invoice.created_by_name && t("finance.detail.createdBy", { name: invoice.created_by_name })].filter(Boolean).join(" · ")}</>;
}

/** The printed page beside what was paid. `drawer`: narrower, and the page comes first on a phone. */
export function InvoiceDetail({ invoice, print, onChanged, drawer = false }: { invoice: Invoice; print: { html: string; name: string } | null; onChanged: () => void; drawer?: boolean }) {
  const t = useT();
  const { me } = useMe();
  const can = (permission: string) => me?.permissions.includes(permission) ?? false;
  const [reversing, setReversing] = useState<Payment | null>(null);
  const draft = invoice.status === "draft";
  // Payments that still count: not undone, and not the undoing itself. None when this person may not see payments.
  const counted = (invoice.payments ?? []).filter((payment) => !payment.reverses_id && !payment.is_reversed);
  const lastPaid = counted.map((payment) => payment.paid_on).sort().at(-1);

  return (
    <div className="flex flex-col gap-5">
      {invoice.cancel_reason && (
        <Alert variant="warning">
          {t("finance.detail.cancelledBecause", { reason: invoice.cancel_reason })}
          {Number(invoice.amount_paid) > 0 && <p className="mt-1">{t("finance.detail.cancelledPaid", { amount: money(invoice.amount_paid, invoice.currency) })}</p>}
        </Alert>
      )}
      {invoice.status === "paid" && (
        <Alert variant="success" title={lastPaid ? t("finance.detail.paidOn", { date: shortDate(lastPaid) }) : t("finance.detail.paidInFull")}>
          {[money(invoice.amount_paid, invoice.currency), ...new Set(counted.map((payment) => t(`finance.method.${payment.method}`)))].join(" · ")}
        </Alert>
      )}

      <div className={cn("grid items-start", drawer ? "gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]" : "gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]")}>
        <div className={cn("min-w-0", !drawer && "max-xl:order-2")}>{print ? <InvoicePreview html={print.html} title={print.name} className="mx-auto max-w-[794px]" /> : <Skeleton className="h-96 w-full rounded-xl" />}</div>
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("finance.detail.summary")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-2 text-sm">
                <Row label={t("finance.word.total")} value={money(invoice.total, invoice.currency)} />
                <Row label={t("finance.detail.paid")} value={money(invoice.amount_paid, invoice.currency)} />
                {Number(invoice.amount_withheld) > 0 && <Row label={t("finance.detail.withheld")} value={money(invoice.amount_withheld, invoice.currency)} />}
                <div className="flex justify-between gap-3 border-t border-border pt-2 text-lg font-semibold">
                  <dt>{t("finance.word.balance")}</dt>
                  <dd className="tabular-nums">{money(invoice.balance, invoice.currency)}</dd>
                </div>
                <Row label={t("finance.word.dueDate")} value={shortDate(invoice.due_date)} />
              </dl>
            </CardContent>
          </Card>
          {!draft && invoice.payments && (
            <Card>
              <CardHeader>
                <CardTitle>{t("finance.detail.payments")}</CardTitle>
              </CardHeader>
              <CardContent>
                {invoice.payments.length === 0 && <p className="text-sm text-muted-foreground">{t("finance.detail.noPayments")}</p>}
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {invoice.payments.map((payment) => (
                    <li key={payment.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-semibold tabular-nums">{money(payment.amount, payment.currency)}</span>
                        <span className="text-muted-foreground tabular-nums">{shortDate(payment.paid_on)}</span>
                      </div>
                      {payment.currency !== invoice.currency && (
                        <p className="text-xs text-muted-foreground tabular-nums">
                          = {money(payment.applied_amount, invoice.currency)} ($1 = {money(payment.exchange_rate, "KHR")})
                        </p>
                      )}
                      {Number(payment.withheld_amount) !== 0 && (
                        <p className="text-xs text-muted-foreground">
                          {t("finance.detail.withheld")}: {money(payment.withheld_amount, invoice.currency)}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">{[t(`finance.method.${payment.method}`), payment.reference, payment.received_by].filter(Boolean).join(" · ")}</p>
                      {(payment.reason || payment.notes) && <p className="text-xs">{payment.reason ?? payment.notes}</p>}
                      <div className="flex items-center gap-2">
                        {payment.reverses_id && <Badge variant="outline">{t("finance.detail.reversalBadge")}</Badge>}
                        {payment.is_reversed && <Badge variant="warning">{t("finance.detail.reversedBadge")}</Badge>}
                        {!payment.reverses_id && !payment.is_reversed && can("invoice_payments.reverse") && (
                          <Button variant="ghost" size="sm" className="-ml-2.5" onClick={() => setReversing(payment)}>
                            <Undo2 className="size-3.5" />
                            {t("finance.detail.reverse")}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {reversing && (
        <ReasonDialog
          title={t("finance.detail.reverseTitle")}
          description={t(invoice.status === "cancelled" ? "finance.detail.reverseCancelledBody" : "finance.detail.reverseBody")}
          action={t("finance.detail.reverse")}
          onClose={() => setReversing(null)}
          onConfirm={async (reason) => {
            await api.finance.payments.reverse(reversing.id, reason);
            notifySuccess(t("finance.detail.reversed"));
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
