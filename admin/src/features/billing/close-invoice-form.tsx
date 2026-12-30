"use client";

import { useState } from "react";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type Invoice } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** Records a payment, or voids a wrong invoice. */
export function CloseInvoiceForm({
  kind,
  invoice,
  onDone,
  onCancel,
}: {
  kind: "pay" | "void";
  invoice: Invoice;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [paidOn, setPaidOn] = useState("");
  const [method, setMethod] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (kind === "pay") await api.billing.pay(invoice.id, { paid_on: paidOn, payment_method: method || null });
      else await api.billing.void(invoice.id, reason);
      onDone();
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border-2 border-primary bg-card p-4">
      <h2 className="font-semibold">
        {t(kind === "pay" ? "billing.payTitle" : "billing.voidTitle", { number: invoice.number })} · {invoice.company?.name} · {invoice.currency}{" "}
        {invoice.amount}
      </h2>
      <div className="flex flex-wrap gap-3">
        {kind === "pay" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="paid-on">{t("billing.paidOn")}</Label>
              <Input id="paid-on" type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="method">{t("billing.method")}</Label>
              <Input id="method" maxLength={50} value={method} onChange={(e) => setMethod(e.target.value)} />
            </div>
          </>
        ) : (
          <div className="w-full space-y-2">
            <Label htmlFor="reason">{t("billing.reason")}</Label>
            <Input id="reason" required maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
      </div>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant={kind === "void" ? "destructive" : "default"} disabled={saving}>
          {saving ? t("common.saving") : t(kind === "pay" ? "billing.markPaid" : "billing.voidIt")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
