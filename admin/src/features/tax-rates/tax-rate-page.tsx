"use client";

import { useCallback, useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { formatDate } from "@/components/shared/format-date";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type TaxRate } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { TaxRateForm } from "./tax-rate-form";

/** The rate being copied, or the upcoming one being changed. */
type Open = { source: TaxRate; id: number | null };

export function TaxRatePage() {
  const t = useT();
  const lang = useLang();
  const canManage = useCan(PERMISSIONS.taxRatesManage);
  const load = useCallback(() => api.taxRates.list(), []);
  const { data, error, setData } = useLoad(load);
  const [open, setOpen] = useState<Open | null>(null);

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("taxRates.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("taxRates.intro")}</p>
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : (
        <>
          {open && (
            <TaxRateForm
              key={`${open.source.id}-${open.id ?? "new"}`}
              source={open.source}
              id={open.id}
              onSaved={(saved) => {
                setData(saved);
                setOpen(null);
              }}
              onCancel={() => setOpen(null)}
            />
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("taxRates.title")}</TableHead>
                <TableHead>{t("taxRates.from")}</TableHead>
                <TableHead>{t("taxRates.note")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((rate) => (
                <TableRow key={rate.id}>
                  <TableCell className="font-medium">{t(`taxRates.${rate.kind}`)}</TableCell>
                  <TableCell>
                    {formatDate(rate.effective_from, lang)}{" "}
                    <Badge variant={rate.in_force ? "success" : rate.editable ? "info" : "outline"}>
                      {rate.in_force ? t("taxRates.inForce") : rate.editable ? t("taxRates.upcoming") : t("taxRates.past")}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal text-muted-foreground">{rate.note}</TableCell>
                  <TableCell className="text-right">
                    {canManage && rate.editable && (
                      <Button variant="ghost" size="sm" onClick={() => setOpen({ source: rate, id: rate.id })}>
                        {t("common.edit")}
                      </Button>
                    )}
                    {canManage && (
                      <Button variant="outline" size="sm" onClick={() => setOpen({ source: rate, id: null })}>
                        {t("taxRates.copy")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
}
