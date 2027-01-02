"use client";

import { useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMe } from "@/contexts/me-context";
import { api, type InvoiceFilter } from "@/lib/api";
import { exportFinanceReport } from "@/lib/excel/specs/finance";
import { isFileReadyToShare } from "@/lib/export/download";
import { useLang, useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";
import { saveFinancePdf } from "@/lib/pdf/finance";

type ReportFilters = { from: string; to: string; currency: string; customer_id: string; type: string; status: InvoiceFilter | "" };

/** "Export report" on the overview: what is on screen, as PDF or Excel. Phones get the share sheet (lib/export/download.ts). */
export function FinanceReportMenu({ filters, customer }: { filters: ReportFilters; /** The chosen customer's name. */ customer?: string }) {
  const t = useT();
  const lang = useLang();
  const { me } = useMe();
  const [busy, setBusy] = useState(false);

  const scope =
    [customer, filters.type && t(`finance.type.${filters.type as "vat" | "commercial"}`), filters.status && t(`finance.status.${filters.status}`)].filter(Boolean).join(" · ") || t("finance.report.everything");

  async function make(kind: "pdf" | "excel") {
    setBusy(true);
    try {
      const report = await api.finance.report(filters);
      if (kind === "pdf") {
        await saveFinancePdf({ company: me?.company?.name ?? "Business OS", generatedBy: me?.user.name, scope, report, lang, t });
      } else {
        const filename = await exportFinanceReport(report, scope);
        if (!isFileReadyToShare()) notifySuccess(t("common.excel.downloaded"), filename);
      }
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" disabled={busy} />}>
        <Download className="size-4" />
        {busy ? t("finance.report.preparing") : t("finance.report.export")}
        <ChevronDown className="size-3.5 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {(
          [
            ["pdf", FileText],
            ["excel", FileSpreadsheet],
          ] as const
        ).map(([kind, Icon]) => (
          <DropdownMenuItem key={kind} onClick={() => make(kind)}>
            <Icon className="size-4" />
            <div className="flex flex-col">
              <span>{t(`finance.report.${kind}`)}</span>
              <span className="text-xs text-muted-foreground">{t(`finance.report.${kind}Hint`)}</span>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
