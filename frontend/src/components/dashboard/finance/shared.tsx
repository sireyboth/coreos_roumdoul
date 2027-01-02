"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, type InvoiceRow } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { notifyError } from "@/lib/notify";
import { printHtmlDocument } from "@/lib/pdf/print";
import { savePdf } from "@/lib/pdf/save";
import { cn } from "@/lib/utils";

/** Plain dropdowns in Finance forms and filters. */
export const SELECT_CLASS =
  "h-9 min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const STATUS_VARIANT = { draft: "secondary", issued: "info", partly_paid: "warning", paid: "success", cancelled: "outline" } as const;

export function InvoiceStatusBadge({ invoice: { status, is_overdue: overdue, paid_before_cancelling: paid } }: { invoice: Pick<InvoiceRow, "status" | "is_overdue" | "paid_before_cancelling"> }) {
  const t = useT();
  return (
    <span className="inline-flex flex-wrap gap-1">
      {paid && <Badge variant={STATUS_VARIANT[paid]}>{t(`finance.status.${paid}`)}</Badge>}
      <Badge variant={STATUS_VARIANT[status]}>{t(`finance.status.${status}`)}</Badge>
      {overdue && <Badge variant="destructive">{t("finance.status.overdue")}</Badge>}
    </span>
  );
}

/** Prints an invoice, or shares it as a PDF on a phone. */
export async function printInvoice(id: number) {
  try {
    const { html, name, receipt } = await api.finance.invoices.html(id);
    // The phone's own PDF maker only knows A4, so a receipt always goes to the print window.
    await (receipt ? printHtmlDocument(html) : savePdf(html, name));
  } catch (err) {
    notifyError(err);
  }
}

const PAPER = { a4: 794, receipt: 302 };

/**
 * An invoice as it will print, shrunk to fit. The frame is sandboxed: the page
 * inside can't run anything or reach the app.
 */
export function InvoicePreview({ html, title, className }: { html: string; title: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const receipt = html.includes('name="receipt-width"');
  const paper = receipt ? PAPER.receipt : PAPER.a4;

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(1, width / paper);
  const height = receipt ? 1000 : 1123;
  // Paper margins come from the printer; on screen they have to be drawn.
  const page = receipt ? html : html.replace("</head>", "<style>body{padding:12mm}</style></head>");

  return (
    <div ref={box} className={cn("overflow-hidden rounded-xl border border-border bg-white shadow-sm", className)} style={{ height: height * scale }}>
      {width > 0 && (
        <iframe
          title={title}
          sandbox=""
          srcDoc={page}
          className="mx-auto block border-0"
          style={{ width: paper, height, transform: `scale(${scale})`, transformOrigin: scale < 1 ? "0 0" : "50% 0" }}
        />
      )}
    </div>
  );
}

/** Asks why before something that stays in the history: cancelling an invoice, reversing a payment. */
export function ReasonDialog({
  title,
  description,
  action,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  action: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      notifyError(err);
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="finance-reason">{t("common.field.reason")}</Label>
            <Textarea id="finance-reason" required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common.action.close")}
            </Button>
            <Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Previous / next for lists the server sends page by page. */
export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  const t = useT();
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <Button variant="outline" size="icon" aria-label={t("common.table.previousPage")} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="size-4" />
      </Button>
      <span className="min-w-16 text-center tabular-nums">
        {page} / {pages}
      </span>
      <Button variant="outline" size="icon" aria-label={t("common.table.nextPage")} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/** The value once typing has paused, so a search doesn't ask the server at every key. */
export function useSettled<T>(value: T, ms = 350): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
