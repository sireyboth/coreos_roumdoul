"use client";

import { useCallback, useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { FormError } from "@/components/shared/form-error";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError, type ExchangeRate } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { ExchangeRateForm } from "./exchange-rate-form";

export function ExchangeRatePage() {
  const t = useT();
  const canManage = useCan(PERMISSIONS.exchangeRatesManage);
  const load = useCallback(() => api.exchangeRates.list(), []);
  const { data, error, setData } = useLoad(load);
  const [editing, setEditing] = useState<ExchangeRate | null>(null);
  const [failed, setFailed] = useState<ApiError | null>(null);

  async function remove(rate: ExchangeRate) {
    if (!window.confirm(t("exchangeRates.confirmRemove", { month: rate.month }))) return;
    setFailed(null);
    try {
      setData(await api.exchangeRates.remove(rate.id));
      setEditing(null);
    } catch (err) {
      setFailed(err as ApiError);
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("exchangeRates.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("exchangeRates.intro")}</p>
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : (
        <>
          {canManage && (
            <ExchangeRateForm
              key={editing?.id ?? `new-${data.data.length}`}
              editing={editing}
              onSaved={(saved) => {
                setData(saved);
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          )}
          <FormError error={failed} />
          {data.data.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("exchangeRates.empty")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("exchangeRates.month")}</TableHead>
                  <TableHead>{t("exchangeRates.rate")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((rate) => (
                  <TableRow key={rate.id}>
                    <TableCell className="tabular-nums">{rate.month}</TableCell>
                    <TableCell className="tabular-nums">{rate.rate}</TableCell>
                    <TableCell className="text-right">
                      {canManage && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => setEditing(rate)}>
                            {t("common.edit")}
                          </Button>
                          <Button variant="destructive" size="sm" onClick={() => remove(rate)}>
                            {t("common.remove")}
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}
