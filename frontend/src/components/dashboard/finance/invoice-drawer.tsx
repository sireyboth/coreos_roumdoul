"use client";

import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceActions } from "@/components/dashboard/finance/invoice-actions";
import { InvoiceDetail, InvoiceSubtitle, useInvoice } from "@/components/dashboard/finance/invoice-detail";
import { InvoiceStatusBadge } from "@/components/dashboard/finance/shared";
import { PHONE_SHEET, SheetHandle, SIDE_SHEET } from "@/components/dashboard/shared/phone-sheet";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** An invoice beside the list: how it prints, what was paid, and its buttons at the bottom. */
export function InvoiceDrawer({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const { invoice, print, error, refresh } = useInvoice(id);

  function changed() {
    refresh();
    onChanged();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl lg:max-w-4xl xl:max-w-5xl", PHONE_SHEET, SIDE_SHEET)}>
        <SheetHandle />
        <DialogHeader className="border-b border-border px-4 pt-2 pr-12 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {invoice ? (invoice.number ?? t("finance.invoices.noNumber")) : t("finance.word.invoice")}
            {invoice && <InvoiceStatusBadge status={invoice.status} overdue={invoice.is_overdue} />}
          </DialogTitle>
          <DialogDescription>{invoice ? <InvoiceSubtitle invoice={invoice} /> : !error && t("common.message.loading")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {invoice && <InvoiceDetail drawer invoice={invoice} print={print} onChanged={changed} />}
          {!invoice && (error ? <Alert variant="destructive">{t("finance.detail.notFound")}</Alert> : <Skeleton className="h-96 w-full rounded-xl" />)}
        </div>
        {invoice && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <InvoiceActions
              invoice={invoice}
              onChanged={changed}
              onDeleted={() => {
                onChanged();
                onClose();
              }}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
