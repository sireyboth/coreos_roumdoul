"use client";

import { useState } from "react";
import { Banknote } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceCards, FormField } from "@/components/dashboard/shared/form-section";
import { SELECT_CLASS } from "@/components/dashboard/finance/shared";
import { useMe } from "@/contexts/me-context";
import { api, ApiError, type Currency, type Invoice, type PaymentMethod } from "@/lib/api";
import { money, newClientKey } from "@/lib/finance/format";
import { useT } from "@/lib/i18n";
import { notifySuccess } from "@/lib/notify";

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** Money received for an invoice. Starts with the whole balance, in the invoice's currency. */
export function PaymentDialog({ invoice, onClose, onSaved }: { invoice: Invoice; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { me } = useMe();
  const [form, setForm] = useState(() => ({
    paid_on: today(),
    method: "cash" as PaymentMethod,
    currency: invoice.currency,
    amount: String(Number(invoice.balance)),
    exchange_rate: String(Number(invoice.exchange_rate)),
    withheld_amount: "",
    reference: "",
    received_by: me?.user.name ?? "",
    notes: "",
  }));
  // One key per window: pressing Save twice, or again after a lost connection, records one payment.
  const [clientKey] = useState(newClientKey);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));
  const converted = form.currency !== invoice.currency;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.finance.invoices.pay(invoice.id, {
        ...form,
        exchange_rate: converted ? form.exchange_rate : null,
        withheld_amount: form.withheld_amount || "0",
        reference: form.reference.trim() || null,
        received_by: form.received_by.trim() || null,
        notes: form.notes.trim() || null,
        client_key: clientKey,
      });
      notifySuccess(t("finance.pay.saved"));
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent variant="drawer">
        <DialogHeader icon={Banknote} tone="emerald">
          <DialogTitle>{t("finance.pay.title")}</DialogTitle>
          <DialogDescription>{t("finance.pay.description", { number: invoice.number ?? "", balance: money(invoice.balance, invoice.currency) })}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <ChoiceCards
            name="payment-method"
            value={form.method}
            onChange={(method) => set({ method })}
            options={(["cash", "bank_transfer", "khqr"] as const).map((value) => ({ value, label: t(`finance.method.${value}`) }))}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <FormField id="payment-amount" label={t("finance.pay.amount")}>
                <Input id="payment-amount" required type="number" min="0" step={form.currency === "KHR" ? "1" : "0.01"} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
              </FormField>
            </div>
            <FormField id="payment-currency" label={t("common.field.currency")}>
              {/* A new currency empties the amount: 110 dollars is not 110 riel. */}
              <select id="payment-currency" className={SELECT_CLASS} value={form.currency} onChange={(e) => set({ currency: e.target.value as Currency, amount: "" })}>
                <option value="USD">USD</option>
                <option value="KHR">KHR</option>
              </select>
            </FormField>
          </div>
          {converted && (
            <FormField id="payment-rate" label={t("finance.word.exchangeRate")} hint={t("finance.pay.applied")}>
              <Input id="payment-rate" required type="number" min="1000" max="20000" step="0.01" inputMode="decimal" value={form.exchange_rate} onChange={(e) => set({ exchange_rate: e.target.value })} />
            </FormField>
          )}
          <FormField id="payment-withheld" label={`${t("finance.pay.withheld")} (${invoice.currency}) ${t("common.field.optional")}`} hint={t("finance.pay.withheldHint")}>
            <Input id="payment-withheld" type="number" min="0" step={invoice.currency === "KHR" ? "1" : "0.01"} inputMode="decimal" value={form.withheld_amount} onChange={(e) => set({ withheld_amount: e.target.value })} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="payment-date" label={t("finance.word.paidOn")}>
              <Input id="payment-date" required type="date" max={today()} value={form.paid_on} onChange={(e) => set({ paid_on: e.target.value })} />
            </FormField>
            <FormField id="payment-reference" label={`${t("finance.word.reference")} ${t("common.field.optional")}`}>
              <Input id="payment-reference" maxLength={100} value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
            </FormField>
          </div>
          <FormField id="payment-received-by" label={t("finance.word.receivedBy")}>
            <Input id="payment-received-by" maxLength={120} value={form.received_by} onChange={(e) => set({ received_by: e.target.value })} />
          </FormField>
          <FormField id="payment-notes" label={`${t("common.field.notes")} ${t("common.field.optional")}`}>
            <Textarea id="payment-notes" maxLength={500} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </FormField>
          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>{t("common.action.cancel")}</DialogClose>
            <Button type="submit" disabled={saving}>
              {t("finance.pay.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
