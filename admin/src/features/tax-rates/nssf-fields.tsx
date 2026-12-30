"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { NssfParams } from "@/lib/api";
import { useT } from "@/lib/i18n";

type Fund = { fund: string; share: string };
type Side = "employee" | "employer";
/** The fields as typed (text), before they become numbers. */
type Draft = { floor: string; ceiling: string } & Record<Side, Fund[]>;

const rows = (funds: Record<string, number>) => Object.entries(funds).map(([fund, share]) => ({ fund, share: String(share) }));
const shares = (list: Fund[]) => Object.fromEntries(list.map((row) => [row.fund.trim(), Number(row.share)]));

export const nssfDraft = (params: NssfParams): Draft => ({
  floor: String(params.wage_floor),
  ceiling: String(params.wage_ceiling),
  employee: rows(params.employee),
  employer: rows(params.employer),
});

export const nssfParams = (draft: Draft): NssfParams => ({
  wage_floor: Number(draft.floor),
  wage_ceiling: Number(draft.ceiling),
  employee: shares(draft.employee),
  employer: shares(draft.employer),
});

export function NssfFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const t = useT();
  const setFund = (side: Side, index: number, change: Partial<Fund>) =>
    onChange({ ...draft, [side]: draft[side].map((row, i) => (i === index ? { ...row, ...change } : row)) });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="floor">{t("taxRates.floor")}</Label>
          <Input id="floor" type="number" min={0} required value={draft.floor} onChange={(e) => onChange({ ...draft, floor: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ceiling">{t("taxRates.ceiling")}</Label>
          <Input id="ceiling" type="number" min={0} required value={draft.ceiling} onChange={(e) => onChange({ ...draft, ceiling: e.target.value })} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(["employee", "employer"] as const).map((side) => (
          <div key={side} className="space-y-2">
            <p className="text-sm font-medium">{t(`taxRates.${side}`)}</p>
            {draft[side].map((row, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input required aria-label={t("taxRates.fund")} value={row.fund} onChange={(e) => setFund(side, index, { fund: e.target.value })} />
                <Input className="w-28 shrink-0" type="number" step="any" min={0} max={1} required aria-label={t("taxRates.share")} value={row.share} onChange={(e) => setFund(side, index, { share: e.target.value })} />
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...draft, [side]: draft[side].filter((_, i) => i !== index) })}>
                  {t("common.remove")}
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...draft, [side]: [...draft[side], { fund: "", share: "" }] })}>
              {t("common.add")}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
