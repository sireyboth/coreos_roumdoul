"use client";

import { useState } from "react";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type SubscriptionCompany } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { CompanyPicker } from "./company-picker";

export function InvoiceForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useT();
  const [company, setCompany] = useState<SubscriptionCompany | null>(null);
  const [fields, setFields] = useState({ amount: "", due_on: "", period_start: "", period_end: "", note: "" });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const field = (name: keyof typeof fields) => ({
    id: `invoice-${name}`,
    value: fields[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setFields({ ...fields, [name]: e.target.value }),
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!company) return;
    setError(null);
    setSaving(true);
    try {
      await api.billing.issue({
        company_id: company.id,
        amount: fields.amount,
        due_on: fields.due_on,
        period_start: fields.period_start || null,
        period_end: fields.period_end || null,
        note: fields.note || null,
      });
      onDone();
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">{t("billing.add")}</h2>
      {/* Which company is being billed must never be in doubt. */}
      <CompanyPicker company={company} onPick={setCompany} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-2">
          <Label htmlFor="invoice-amount">{t("billing.amountUsd")}</Label>
          <Input inputMode="decimal" required {...field("amount")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invoice-due_on">{t("billing.dueOn")}</Label>
          <Input type="date" required {...field("due_on")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invoice-period_start">{t("billing.periodStart")}</Label>
          <Input type="date" {...field("period_start")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invoice-period_end">{t("billing.periodEnd")}</Label>
          <Input type="date" min={fields.period_start} {...field("period_end")} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="invoice-note">{t("billing.note")}</Label>
        <Input maxLength={255} {...field("note")} />
      </div>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={saving || !company}>
          {saving ? t("common.saving") : t("billing.issue")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
