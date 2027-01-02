"use client";

import { useRef } from "react";
import { ReceiptText } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceForm } from "@/components/dashboard/finance/invoice-form";
import { PHONE_SHEET, SheetHandle } from "@/components/dashboard/shared/phone-sheet";
import { useApi } from "@/hooks/use-api";
import { api, type Invoice, type InvoiceOptions } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The window a new invoice is written in, or a draft is changed in. */
export function InvoiceDialog({ invoice, onClose, onSaved }: { invoice?: Invoice; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const confirm = useConfirm();
  const { data: options, error } = useApi(() => api.finance.options(), []);
  const dirty = useRef(false);
  const asking = useRef(false);

  async function close() {
    if (asking.current) return;
    if (dirty.current) {
      asking.current = true;
      const discard = await confirm({ title: t("employees.editDialog.discardTitle"), description: t("employees.editDialog.discardHint"), confirmLabel: t("employees.editDialog.discard"), destructive: true });
      asking.current = false;
      if (!discard) return;
    }
    onClose();
  }

  return (
    // A click beside the window never closes it: an invoice takes too long to type again.
    <Dialog open disablePointerDismissal onOpenChange={(open) => !open && void close()}>
      <DialogContent className={cn("flex max-h-[94dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[calc(100%-3rem)] xl:max-w-6xl", PHONE_SHEET)}>
        <SheetHandle />
        <DialogHeader icon={ReceiptText} tone="indigo" className="border-b border-border px-4 pt-2 pr-12 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
          <DialogTitle className="text-lg font-semibold">{invoice ? t("finance.form.editTitle") : t("finance.form.newTitle")}</DialogTitle>
          <DialogDescription>{options ? t("finance.form.description", { number: options.next_number }) : t("common.message.loading")}</DialogDescription>
        </DialogHeader>
        {options ? (
          <InvoiceForm
            options={invoice ? withCustomer(options, invoice) : options}
            invoice={invoice}
            onDirtyChange={(now) => {
              dirty.current = now;
            }}
            onSaved={() => {
              onSaved();
              onClose();
            }}
          />
        ) : (
          <div className="p-4 sm:p-6">{error ? <Alert variant="destructive">{error}</Alert> : <Skeleton className="h-96 w-full rounded-xl" />}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A customer hidden since the draft was written is still the draft's customer. */
function withCustomer(options: InvoiceOptions, invoice: Invoice): InvoiceOptions {
  if (options.customers.some((c) => c.id === invoice.customer.id)) return options;
  return { ...options, customers: [...options.customers, { ...invoice.customer, kind: "company", phone: null, vat_tin: null, address_en: null, address_km: null }] };
}
