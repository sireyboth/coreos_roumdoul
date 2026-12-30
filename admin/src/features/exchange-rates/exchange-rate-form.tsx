"use client";

import { useState } from "react";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type ExchangeRate } from "@/lib/api";
import { useT } from "@/lib/i18n";

export function ExchangeRateForm({
  editing,
  onSaved,
  onCancel,
}: {
  editing: ExchangeRate | null;
  onSaved: (saved: { data: ExchangeRate[] }) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [month, setMonth] = useState(editing?.month ?? "");
  const [rate, setRate] = useState(editing?.rate ?? "");
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onSaved(await api.exchangeRates.save(editing?.id ?? null, { month, rate }));
    } catch (err) {
      setError(err as ApiError);
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">{editing ? t("exchangeRates.editTitle", { month: editing.month }) : t("exchangeRates.addTitle")}</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <Label htmlFor="month">{t("exchangeRates.month")}</Label>
          <Input id="month" type="month" required value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="rate">{t("exchangeRates.rate")}</Label>
          <Input id="rate" inputMode="decimal" required value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        <Button type="submit" disabled={saving}>
          {saving ? t("common.saving") : editing ? t("common.save") : t("common.add")}
        </Button>
        {editing && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
      <FormError error={error} />
    </form>
  );
}
