"use client";

import { useState } from "react";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type TaxRate, type TaxRateInput } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { NssfFields, nssfDraft, nssfParams } from "./nssf-fields";
import { TaxOnSalaryFields, taxDraft, taxParams } from "./tax-on-salary-fields";

export function TaxRateForm({
  source,
  id,
  onSaved,
  onCancel,
}: {
  source: TaxRate;
  /** null = a new rate, started from `source`. */
  id: number | null;
  onSaved: (saved: { data: TaxRate[] }) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [from, setFrom] = useState(id === null ? "" : source.effective_from);
  const [note, setNote] = useState(id === null ? "" : (source.note ?? ""));
  const [tax, setTax] = useState(() => (source.kind === "tax_on_salary" ? taxDraft(source.params) : null));
  const [nssf, setNssf] = useState(() => (source.kind === "nssf" ? nssfDraft(source.params) : null));
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const base = { effective_from: from, note: note || null };
    const input: TaxRateInput = tax
      ? { ...base, kind: "tax_on_salary", params: taxParams(tax) }
      : { ...base, kind: "nssf", params: nssfParams(nssf!) };
    try {
      onSaved(await api.taxRates.save(id, input));
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border-2 border-primary/40 bg-card p-5">
      <h2 className="font-semibold">{t(id === null ? "taxRates.newTitle" : "taxRates.editTitle", { kind: t(`taxRates.${source.kind}`) })}</h2>
      <p className="rounded-lg bg-warning/15 px-3 py-2 text-sm text-warning">{t("taxRates.check")}</p>
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div className="space-y-2">
          <Label htmlFor="from">{t("taxRates.from")}</Label>
          <Input id="from" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="note">{t("taxRates.note")}</Label>
          <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("taxRates.hint")}</p>
      {tax && <TaxOnSalaryFields draft={tax} onChange={setTax} />}
      {nssf && <NssfFields draft={nssf} onChange={setNssf} />}
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? t("common.saving") : t("common.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
