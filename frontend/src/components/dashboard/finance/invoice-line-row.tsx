"use client";

import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/dashboard/shared/form-section";
import { SELECT_CLASS } from "@/components/dashboard/finance/shared";
import type { Currency, DiscountType, InvoiceLineInput, InvoiceLineTotals } from "@/lib/api";
import { money } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type Line = InvoiceLineInput & { key: string };

/** Lets the form put the cursor on a line that isn't finished. */
export const lineInputId = (key: string) => `line-${key}`;

/*
 * The columns follow the width of the card, not the screen (`@2xl` = the card is
 * 42rem or wider), because the menu and the summary also take their share.
 * Narrower than that, a line stacks and its labels come back.
 */
const COLUMNS = "@2xl:grid-cols-[minmax(0,1fr)_5rem_5rem_7.5rem_7rem_2.25rem]";

/** Column names above the lines, when there is room for columns. */
export function InvoiceLineHeader({ currency }: { currency: Currency }) {
  const t = useT();
  return (
    <div aria-hidden className={cn("hidden gap-2 px-3 text-xs font-medium text-muted-foreground @2xl:grid", COLUMNS)}>
      <span>{t("finance.form.item")}</span>
      <span>{t("finance.form.quantity")}</span>
      <span>{t("finance.form.unit")}</span>
      <span>
        {t("finance.form.unitPrice")} ({currency})
      </span>
      <span className="text-right">{t("finance.word.total")}</span>
    </div>
  );
}

/** One thing being sold. What is rarely needed waits behind a link that says what it holds. */
export function InvoiceLineRow({
  line,
  number,
  currency,
  vat,
  total,
  autoFocus,
  onChange,
  onRemove,
  onEnter,
}: {
  line: Line;
  number: number;
  currency: Currency;
  /** The invoice charges VAT, so each line can be left out of it. */
  vat: boolean;
  total?: InvoiceLineTotals;
  autoFocus?: boolean;
  onChange: (changes: Partial<Line>) => void;
  onRemove: () => void;
  onEnter: () => void;
}) {
  const t = useT();
  const khmerFirst = useLang() === "km";
  const [open, setOpen] = useState(false);

  // The language on screen is asked for first, the other one is an extra.
  const main = khmerFirst ? "description_km" : "description";
  const other = khmerFirst ? "description" : "description_km";
  const otherLabel = khmerFirst ? t("finance.form.descriptionEn") : t("finance.form.descriptionKm");

  const discount = Number(line.discount_value) > 0 && (line.discount_type === "percent" ? `${Number(line.discount_value)}%` : money(line.discount_value, currency));
  const extras = [line[other], discount && `${t("finance.form.discount")} ${discount}`, vat && !line.taxable && t("finance.form.noVat")].filter(Boolean).join(" · ");

  function keyDown(e: React.KeyboardEvent) {
    // Enter moves on to the next line instead of sending the whole invoice.
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    onEnter();
  }

  return (
    <div onKeyDown={keyDown} className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <div className={cn("grid grid-cols-6 items-end gap-2", COLUMNS)}>
        <Cell id={lineInputId(line.key)} label={`${number}. ${t("finance.form.item")}`} className="order-1 col-span-5 @2xl:col-span-1">
          <Input
            id={lineInputId(line.key)}
            autoFocus={autoFocus}
            className="h-9"
            placeholder={t("finance.form.itemPlaceholder")}
            maxLength={500}
            value={line[main] ?? ""}
            onChange={(e) => onChange({ [main]: e.target.value })}
          />
        </Cell>
        <Cell id={`quantity-${line.key}`} label={t("finance.form.quantity")}>
          <Input id={`quantity-${line.key}`} className="h-9" required type="number" min="0.001" step="0.001" inputMode="decimal" value={line.quantity} onChange={(e) => onChange({ quantity: e.target.value })} />
        </Cell>
        <Cell id={`unit-${line.key}`} label={t("finance.form.unit")}>
          <Input id={`unit-${line.key}`} className="h-9" maxLength={30} value={line.unit ?? ""} onChange={(e) => onChange({ unit: e.target.value })} />
        </Cell>
        <Cell id={`price-${line.key}`} label={`${t("finance.form.unitPrice")} (${currency})`}>
          <Input id={`price-${line.key}`} className="h-9" required type="number" min="0" step="0.0001" inputMode="decimal" placeholder="0" value={line.unit_price} onChange={(e) => onChange({ unit_price: e.target.value })} />
        </Cell>
        <div className="order-4 col-span-6 flex items-center justify-between gap-2 @2xl:order-3 @2xl:col-span-1 @2xl:h-9 @2xl:justify-end">
          <span className="text-xs text-muted-foreground @2xl:sr-only">{t("finance.word.total")}</span>
          <span className="truncate font-semibold tabular-nums">{total ? money(total.total, currency) : "–"}</span>
        </div>
        <Button type="button" variant="ghost" size="icon" className="order-2 size-9 justify-self-end text-muted-foreground @2xl:order-5" aria-label={t("finance.form.removeLine", { n: number })} onClick={onRemove}>
          <Trash2 className="size-4" />
        </Button>
      </div>

      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-fit max-w-full items-center gap-1 rounded text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ChevronDown className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-180")} />
        <span className={cn("truncate", extras && !open && "text-foreground")}>{(!open && extras) || t(vat ? "finance.form.lineMoreVat" : "finance.form.lineMore")}</span>
      </button>
      {open && (
        <div className="grid items-end gap-3 @lg:grid-cols-2">
          <FormField id={`other-${line.key}`} label={otherLabel}>
            <Input id={`other-${line.key}`} className="h-9" maxLength={500} value={line[other] ?? ""} onChange={(e) => onChange({ [other]: e.target.value })} />
          </FormField>
          <FormField id={`discount-${line.key}`} label={t("finance.form.discount")}>
            <DiscountInput id={`discount-${line.key}`} type={line.discount_type} value={line.discount_value} currency={currency} onChange={onChange} />
          </FormField>
          {vat && (
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={line.taxable} onChange={(e) => onChange({ taxable: e.target.checked })} />
              {t("finance.form.taxable")}
            </label>
          )}
        </div>
      )}
    </div>
  );
}

/** A box whose label is only read aloud once the column names are on show. */
function Cell({ id, label, className = "order-3 col-span-2 @2xl:col-span-1", children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={id} className="block truncate text-xs text-muted-foreground @2xl:sr-only">
        {label}
      </Label>
      {children}
    </div>
  );
}

/** A discount as a percentage or an amount. */
export function DiscountInput({
  id,
  type,
  value,
  currency,
  onChange,
}: {
  id: string;
  type: DiscountType;
  value: string;
  currency: Currency;
  onChange: (changes: { discount_type?: DiscountType; discount_value?: string }) => void;
}) {
  const t = useT();
  return (
    <div className="flex gap-1.5">
      <Input id={id} className="h-9" type="number" min="0" max={type === "percent" ? 100 : undefined} step="0.01" inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange({ discount_value: e.target.value })} />
      <select aria-label={t("common.field.type")} className={cn(SELECT_CLASS, "w-18 shrink-0 px-2")} value={type} onChange={(e) => onChange({ discount_type: e.target.value as DiscountType })}>
        <option value="percent">%</option>
        <option value="fixed">{currency}</option>
      </select>
    </div>
  );
}
