"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TaxOnSalaryParams } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** The fields as typed (text), before they become numbers. */
type Draft = { brackets: { up_to: string; rate: string }[]; dependent: string; nonResident: string; deductNssf: boolean };

export const taxDraft = (params: TaxOnSalaryParams): Draft => ({
  brackets: params.brackets.map((bracket) => ({ up_to: bracket.up_to?.toString() ?? "", rate: String(bracket.rate) })),
  dependent: String(params.dependent_allowance),
  nonResident: String(params.non_resident_rate),
  deductNssf: params.deduct_employee_nssf,
});

export const taxParams = (draft: Draft): TaxOnSalaryParams => ({
  brackets: draft.brackets.map((bracket) => ({ up_to: bracket.up_to === "" ? null : Number(bracket.up_to), rate: Number(bracket.rate) })),
  dependent_allowance: Number(draft.dependent),
  non_resident_rate: Number(draft.nonResident),
  deduct_employee_nssf: draft.deductNssf,
});

export function TaxOnSalaryFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const t = useT();
  const setBracket = (index: number, change: Partial<Draft["brackets"][number]>) =>
    onChange({ ...draft, brackets: draft.brackets.map((bracket, i) => (i === index ? { ...bracket, ...change } : bracket)) });

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("taxRates.brackets")}</p>
        {draft.brackets.map((bracket, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              className="w-44"
              type="number"
              min={1}
              aria-label={t("taxRates.upTo")}
              placeholder={index === draft.brackets.length - 1 ? t("taxRates.upToLast") : t("taxRates.upTo")}
              value={bracket.up_to}
              onChange={(e) => setBracket(index, { up_to: e.target.value })}
            />
            <Input className="w-28 shrink-0" type="number" step="any" min={0} max={1} required aria-label={t("taxRates.share")} value={bracket.rate} onChange={(e) => setBracket(index, { rate: e.target.value })} />
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...draft, brackets: draft.brackets.filter((_, i) => i !== index) })}>
              {t("common.remove")}
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...draft, brackets: [...draft.brackets, { up_to: "", rate: "" }] })}>
          {t("common.add")}
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="dependent">{t("taxRates.dependent")}</Label>
          <Input id="dependent" type="number" min={0} required value={draft.dependent} onChange={(e) => onChange({ ...draft, dependent: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="nonResident">{t("taxRates.nonResident")}</Label>
          <Input id="nonResident" type="number" step="any" min={0} max={1} required value={draft.nonResident} onChange={(e) => onChange({ ...draft, nonResident: e.target.value })} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={draft.deductNssf} onChange={(e) => onChange({ ...draft, deductNssf: e.target.checked })} />
        {t("taxRates.deductNssf")}
      </label>
    </div>
  );
}
