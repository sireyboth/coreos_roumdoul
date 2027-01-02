"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceActions } from "@/components/dashboard/finance/invoice-actions";
import { InvoiceDetail, InvoiceSubtitle, useInvoice } from "@/components/dashboard/finance/invoice-detail";
import { InvoiceStatusBadge } from "@/components/dashboard/finance/shared";
import { useT } from "@/lib/i18n";

/** One invoice on a page of its own: where QR codes, payments and the overview link to. The list shows the same in a drawer. */
export default function InvoicePage() {
  const t = useT();
  const router = useRouter();
  const id = Number(useParams<{ id: string }>().id);
  const { invoice, print, error, refresh } = useInvoice(id);

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <Button variant="ghost" size="sm" className="w-fit" nativeButton={false} render={<Link href="/dashboard/finance/invoices" />}>
        <ArrowLeft className="size-4" />
        {t("finance.invoices.title")}
      </Button>
      {!invoice && (error ? <Alert variant="destructive">{t("finance.detail.notFound")}</Alert> : <Skeleton className="h-96 w-full rounded-xl" />)}
      {invoice && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{invoice.number ?? t("finance.invoices.noNumber")}</h1>
                <InvoiceStatusBadge status={invoice.status} overdue={invoice.is_overdue} />
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                <InvoiceSubtitle invoice={invoice} />
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <InvoiceActions invoice={invoice} onChanged={refresh} onDeleted={() => router.replace("/dashboard/finance/invoices")} />
            </div>
          </div>
          <InvoiceDetail invoice={invoice} print={print} onChanged={refresh} />
        </>
      )}
    </div>
  );
}
