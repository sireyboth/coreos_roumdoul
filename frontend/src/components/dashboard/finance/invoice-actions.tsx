"use client";

import { useState } from "react";
import { Banknote, Pencil, Printer, Send, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { InvoiceDialog } from "@/components/dashboard/finance/invoice-dialog";
import { PaymentDialog } from "@/components/dashboard/finance/payment-dialog";
import { printInvoice, ReasonDialog } from "@/components/dashboard/finance/shared";
import { useMe } from "@/contexts/me-context";
import { api, type Invoice, type InvoiceRow } from "@/lib/api";
import { money } from "@/lib/finance/format";
import { useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

/**
 * Everything that can be done with an invoice now: its status and the person's
 * rights decide which buttons show. Used on each row of the list (`compact`:
 * the less common ones are icons) and at the top of the invoice's own page.
 */
export function InvoiceActions({
  invoice,
  compact = false,
  onChanged,
  onDeleted = onChanged,
}: {
  invoice: InvoiceRow;
  compact?: boolean;
  onChanged: () => void;
  onDeleted?: () => void;
}) {
  const t = useT();
  const confirm = useConfirm();
  const { me } = useMe();
  const can = (permission: string) => me?.permissions.includes(permission) ?? false;
  const [dialog, setDialog] = useState<{ kind: "edit" | "pay"; invoice: Invoice } | { kind: "cancel" } | null>(null);
  const [busy, setBusy] = useState(false);

  const draft = invoice.status === "draft";
  const owed = invoice.status === "issued" || invoice.status === "partly_paid";
  const received = Number(invoice.amount_paid) > 0;

  /** One at a time: a second press while the first is on its way does nothing. */
  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      notifyError(err);
      onChanged();
    }
    setBusy(false);
  }

  // A row of the list doesn't carry the lines or the rate, so the newest invoice is fetched first.
  const open = (kind: "edit" | "pay") => run(async () => setDialog({ kind, invoice: await api.finance.invoices.get(invoice.id) }));

  async function issue() {
    if (!(await confirm({ title: t("finance.detail.issueTitle"), description: t("finance.detail.issueBody"), confirmLabel: t("finance.detail.issue") }))) return;
    await run(async () => {
      const issued = await api.finance.invoices.issue(invoice.id);
      notifySuccess(t("finance.detail.issued", { number: issued.number ?? "" }));
      onChanged();
    });
  }

  async function remove() {
    if (!(await confirm({ title: t("finance.detail.deleteTitle"), description: t("finance.detail.deleteBody"), confirmLabel: t("common.action.delete"), destructive: true }))) return;
    await run(async () => {
      await api.finance.invoices.remove(invoice.id);
      notifySuccess(t("common.message.deleted"));
      onDeleted();
    });
  }

  const size = compact ? "sm" : "default";
  const extra = (Icon: LucideIcon, label: string, onClick: () => void, variant: "outline" | "destructive" = "outline") => (
    <Button variant={variant} size={compact ? "icon-sm" : size} disabled={busy} title={compact ? label : undefined} aria-label={label} onClick={onClick}>
      <Icon className={compact ? "size-3.5" : "size-4"} />
      {!compact && label}
    </Button>
  );

  return (
    <>
      {draft && can("invoices.issue") && (
        <Button size={size} variant={compact ? "outline" : "default"} disabled={busy} onClick={issue}>
          <Send className={compact ? "size-3.5" : "size-4"} />
          {t("finance.detail.issue")}
        </Button>
      )}
      {owed && can("invoice_payments.manage") && (
        <Button size={size} variant={compact ? "outline" : "default"} disabled={busy} onClick={() => open("pay")}>
          <Banknote className={compact ? "size-3.5" : "size-4"} />
          {t("finance.detail.pay")}
        </Button>
      )}
      <Button size={size} variant="outline" disabled={busy} onClick={() => run(() => printInvoice(invoice.id))}>
        <Printer className={compact ? "size-3.5" : "size-4"} />
        {t("finance.detail.print")}
      </Button>
      {draft && can("invoices.manage") && extra(Pencil, t("common.action.edit"), () => open("edit"))}
      {/* One button to be rid of an invoice: a draft is deleted, an issued one is cancelled and keeps its number. */}
      {draft
        ? can("invoices.manage") && extra(Trash2, t("common.action.delete"), remove, "destructive")
        : invoice.status !== "cancelled" && can("invoices.cancel") && extra(Trash2, t("finance.detail.cancel"), () => setDialog({ kind: "cancel" }), "destructive")}

      {dialog?.kind === "edit" && <InvoiceDialog invoice={dialog.invoice} onClose={() => setDialog(null)} onSaved={onChanged} />}
      {dialog?.kind === "pay" && <PaymentDialog invoice={dialog.invoice} onClose={() => setDialog(null)} onSaved={onChanged} />}
      {dialog?.kind === "cancel" && (
        <ReasonDialog
          title={t("finance.detail.cancelTitle")}
          description={received ? t("finance.detail.cancelPaidBody", { status: t(`finance.status.${invoice.status}`), amount: money(invoice.amount_paid, invoice.currency) }) : t("finance.detail.cancelBody")}
          action={t("finance.detail.cancel")}
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await api.finance.invoices.cancel(invoice.id, reason);
            notifySuccess(t("finance.detail.cancelled"));
            onChanged();
          }}
        />
      )}
    </>
  );
}
