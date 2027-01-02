"use client";

import { useEffect, useState } from "react";
import { Building2, CalendarDays, CheckCircle2, ChevronDown, Circle, Package, Plus, User, UserPlus, Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceCards, FormField, FormSection, ToggleRow } from "@/components/dashboard/shared/form-section";
import { CustomerDialog } from "@/components/dashboard/finance/customer-dialog";
import { DiscountInput, InvoiceLineHeader, InvoiceLineRow, lineInputId, type Line } from "@/components/dashboard/finance/invoice-line-row";
import { SELECT_CLASS } from "@/components/dashboard/finance/shared";
import { useMe } from "@/contexts/me-context";
import {
  api,
  ApiError,
  type Currency,
  type DiscountType,
  type Invoice,
  type InvoiceField,
  type InvoiceInput,
  type InvoiceLineTotals,
  type InvoiceOptions,
  type InvoiceTotals,
  type InvoiceType,
} from "@/lib/api";
import { bothNames, money, nameOf, newClientKey } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";

/** Details a VAT invoice is expected to show; leaving one off brings up the warning. */
export const VAT_FIELDS: InvoiceField[] = ["seller_address", "seller_tin", "customer", "customer_address", "customer_tin"];

/** Days to pay offered as one tap, besides the company's own. */
const DUE_DAYS = [0, 7, 15, 30];

const plain = (value: string) => String(Number(value));

const emptyLine = (): Line => ({
  key: newClientKey(),
  finance_item_id: null,
  description: "",
  description_km: "",
  quantity: "1",
  unit: "",
  unit_price: "",
  discount_type: "percent",
  discount_value: "",
  taxable: true,
});

/** Nothing typed on it yet, so a saved item can take its place. */
const isBlank = (line: Line) => !line.description?.trim() && !line.description_km?.trim() && line.unit_price === "";

const isPriced = (line: Line) => Number(line.quantity) > 0 && line.unit_price !== "";

const isComplete = (line: Line) =>
  isPriced(line) && Boolean(line.description?.trim() || line.description_km?.trim()) && !(line.discount_type === "percent" && Number(line.discount_value) > 100);

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** What the form starts with: the draft being edited, or the company's defaults. */
function initial(options: InvoiceOptions, invoice?: Invoice) {
  if (invoice) {
    return {
      customer_id: String(invoice.customer.id),
      branch_id: invoice.branch_id ? String(invoice.branch_id) : "",
      type: invoice.type,
      currency: invoice.currency,
      issue_date: invoice.issue_date,
      due_date: invoice.due_date,
      exchange_rate: plain(invoice.exchange_rate),
      exchange_rate_date: invoice.exchange_rate_date,
      // A commercial draft keeps no rate; offer the company's again in case it becomes a VAT invoice.
      vat_rate: plain(invoice.type === "vat" ? invoice.vat_rate : options.defaults.vat_rate),
      prices_include_vat: invoice.prices_include_vat,
      discount_type: invoice.discount_type,
      discount_value: Number(invoice.discount_value) ? plain(invoice.discount_value) : "",
      description: invoice.description ?? "",
      payment_terms: invoice.payment_terms ?? "",
      notes: invoice.notes ?? "",
    };
  }
  const { defaults, today } = options;
  return {
    customer_id: "",
    branch_id: options.branch_required && options.branches.length === 1 ? String(options.branches[0].id) : "",
    type: (defaults.vat_tin ? "vat" : "commercial") as InvoiceType,
    currency: defaults.default_currency,
    issue_date: today,
    due_date: addDays(today, defaults.due_days),
    exchange_rate: defaults.default_exchange_rate ? plain(defaults.default_exchange_rate) : "",
    exchange_rate_date: today,
    vat_rate: plain(defaults.vat_rate),
    prices_include_vat: false,
    discount_type: "percent" as DiscountType,
    discount_value: "",
    description: "",
    payment_terms: defaults.payment_terms ?? "",
    notes: defaults.notes ?? "",
  };
}

/**
 * Writes or edits a draft invoice, inside InvoiceDialog: the fields scroll, the
 * buttons stay. Every total on it comes from the server.
 */
export function InvoiceForm({
  options,
  invoice,
  onDirtyChange,
  onSaved,
}: {
  options: InvoiceOptions;
  invoice?: Invoice;
  /** Something was typed or chosen that closing would lose. */
  onDirtyChange: (dirty: boolean) => void;
  onSaved: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const confirm = useConfirm();
  const { me } = useMe();
  const can = (permission: string) => me?.permissions.includes(permission) ?? false;

  const [form, setForm] = useState(() => initial(options, invoice));
  const [lines, setLines] = useState<Line[]>(() =>
    invoice
      ? invoice.items.map((item) => ({
          ...item,
          key: String(item.id),
          description: item.description ?? "",
          description_km: item.description_km ?? "",
          unit: item.unit ?? "",
          quantity: plain(item.quantity),
          unit_price: plain(item.unit_price),
          discount_value: Number(item.discount_value) ? plain(item.discount_value) : "",
        }))
      : [emptyLine()],
  );
  const [customers, setCustomers] = useState(options.customers);
  const [clientKey] = useState(newClientKey);
  const [totals, setTotals] = useState<(InvoiceTotals & { items: InvoiceLineTotals[] }) | null>(null);
  /** Why the server can't add it up, such as a discount bigger than the price. */
  const [totalsError, setTotalsError] = useState<string | null>(null);
  const [focusLine, setFocusLine] = useState<string | null>(null);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const typed = JSON.stringify([form, lines]);
  const [untouched] = useState(typed);
  useEffect(() => onDirtyChange(typed !== untouched), [typed, untouched, onDirtyChange]);

  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));
  const setLine = (key: string, changes: Partial<Line>) => setLines((now) => now.map((line) => (line.key === key ? { ...line, ...changes } : line)));

  const moneyInput = {
    type: form.type,
    currency: form.currency,
    exchange_rate: form.exchange_rate,
    vat_rate: form.vat_rate || "0",
    prices_include_vat: form.prices_include_vat,
    discount_type: form.discount_type,
    discount_value: form.discount_value || "0",
    items: lines.map((line) => ({
      finance_item_id: line.finance_item_id,
      quantity: line.quantity,
      unit_price: line.unit_price,
      discount_type: line.discount_type,
      taxable: line.taxable,
      description: line.description?.trim() || null,
      description_km: line.description_km?.trim() || null,
      unit: line.unit?.trim() || null,
      discount_value: line.discount_value || "0",
    })),
  };

  // The totals follow the typing. An unfinished line can't be added up yet, so the old totals step aside.
  const taxReady = Number(form.exchange_rate) >= 1000 && Number(form.exchange_rate) <= 20000 && form.exchange_rate_date !== "" && Number(form.vat_rate) >= 0 && Number(form.vat_rate) <= 100;
  const ready = taxReady && lines.every(isPriced);
  const asked = JSON.stringify(moneyInput);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      setTotalsError(null);
      if (!ready) return setTotals(null);
      api.finance.invoices
        .calculate(JSON.parse(asked))
        .then((result) => current && setTotals(result))
        .catch((err) => {
          if (!current) return;
          setTotals(null);
          setTotalsError(err instanceof ApiError ? (Object.values(err.errors ?? {}).flat()[0] ?? err.message) : t("common.message.somethingWrong"));
        });
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, ready, t]);

  const [taxOpen, setTaxOpen] = useState(!taxReady);
  const [moreOpen, setMoreOpen] = useState(false);

  function addLine(line = emptyLine()) {
    setLines((now) => [...now, line]);
    setFocusLine(line.key);
  }

  /** Puts a saved item on the first blank line, or on a new one. */
  function addSavedItem(id: string) {
    const item = options.items.find((i) => String(i.id) === id);
    if (!item) return;
    // Saved in the other currency: start from today's rate. Only a suggestion, the price can be changed.
    const rate = Number(form.exchange_rate);
    const price = Number(item.unit_price);
    const suggested = item.currency === form.currency ? String(price) : !rate ? "" : form.currency === "KHR" ? String(Math.round(price * rate)) : String(Number((price / rate).toFixed(2)));
    const filled = { finance_item_id: item.id, description: item.name_en ?? "", description_km: item.name_km ?? "", unit: item.unit ?? "", unit_price: suggested, taxable: item.taxable };
    const blank = lines.find(isBlank);
    if (blank) setLine(blank.key, filled);
    else setLines((now) => [...now, { ...emptyLine(), ...filled }]);
  }

  function removeLine(key: string) {
    setLines((now) => (now.length > 1 ? now.filter((line) => line.key !== key) : [emptyLine()]));
  }

  /** Enter goes to the next line, and makes one after the last. */
  function nextLine(index: number) {
    const next = lines[index + 1];
    if (next) focusOn(lineInputId(next.key));
    else if (!isBlank(lines[index])) addLine();
  }

  const customer = customers.find((c) => String(c.id) === form.customer_id);
  const warnings =
    form.type === "vat"
      ? [
          !options.defaults.vat_tin && t("finance.form.vatNoSellerTin"),
          customer && !customer.vat_tin && t("finance.form.vatNoCustomerTin"),
          options.defaults.hidden_fields.some((field) => VAT_FIELDS.includes(field)) && t("finance.form.vatHiddenFields"),
        ].filter((text): text is string => Boolean(text))
      : [];

  // Everything an invoice can't do without. Pressing one that is missing goes to it.
  const unfinished = lines.find((line) => !isComplete(line));
  const checks = [
    { label: t("finance.word.customer"), done: Boolean(form.customer_id), go: () => focusOn("invoice-customer") },
    ...(options.branch_required ? [{ label: t("common.field.branch"), done: Boolean(form.branch_id), go: () => focusOn("invoice-branch") }] : []),
    { label: t("finance.form.checkItems"), done: !unfinished, go: () => unfinished && focusOn(lineInputId(unfinished.key)) },
    {
      label: t("finance.form.taxSection"),
      done: taxReady,
      go: () => {
        setTaxOpen(true);
        focusOn("invoice-rate");
      },
    },
  ];
  const complete = checks.every((check) => check.done);

  const dueChoices = [...new Set([...DUE_DAYS, options.defaults.due_days])].sort((a, b) => a - b);
  const taxSummary = [
    Number(form.exchange_rate) > 0 && `$1 = ${Number(form.exchange_rate).toLocaleString("en-US")} ៛`,
    form.type === "vat" && `${t("finance.form.vat")} ${Number(form.vat_rate)}% ${t(form.prices_include_vat ? "finance.form.vatInside" : "finance.form.vatOnTop")}`,
  ];
  const moreSummary = [
    Number(form.discount_value) > 0 && `${t("finance.form.discount")} ${form.discount_type === "percent" ? `${Number(form.discount_value)}%` : money(form.discount_value, form.currency)}`,
    form.description.trim(),
    form.payment_terms.trim(),
    form.notes.trim(),
  ];

  async function save(issue: boolean) {
    if (issue && !(await confirm({ title: t("finance.detail.issueTitle"), description: t("finance.detail.issueBody"), confirmLabel: t("finance.detail.issue") }))) return;

    setErrors([]);
    setSaving(true);
    const data: InvoiceInput = {
      ...moneyInput,
      customer_id: Number(form.customer_id),
      branch_id: form.branch_id ? Number(form.branch_id) : null,
      issue_date: form.issue_date,
      due_date: form.due_date,
      exchange_rate_date: form.exchange_rate_date,
      description: form.description.trim() || null,
      payment_terms: form.payment_terms.trim() || null,
      notes: form.notes.trim() || null,
    };
    let saved: Invoice;
    try {
      saved = invoice ? await api.finance.invoices.update(invoice.id, data) : await api.finance.invoices.create({ ...data, client_key: clientKey });
    } catch (err) {
      setErrors(err instanceof ApiError ? (err.errors ? [...new Set(Object.values(err.errors).flat())] : [err.message]) : [t("common.message.somethingWrong")]);
      setSaving(false);
      return;
    }
    // The draft is safe by now. If issuing fails, it says why and stays a draft.
    try {
      if (issue) {
        const issued = await api.finance.invoices.issue(saved.id);
        notifySuccess(t("finance.detail.issued", { number: issued.number ?? "" }));
      } else {
        notifySuccess(t("finance.form.saved"));
      }
    } catch (err) {
      notifyError(err);
    }
    onSaved();
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    void save(button?.value === "issue");
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 items-start gap-5 overflow-y-auto overscroll-contain p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <FormSection icon={Users} tone="from-sky-500 to-indigo-500" title={`1. ${t("finance.word.customer")}`} hint={t("finance.form.customerHint")}>
            {customer ? (
              <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">{customer.kind === "company" ? <Building2 className="size-5" /> : <User className="size-5" />}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold wrap-anywhere">{bothNames(customer)}</p>
                  <p className="text-muted-foreground wrap-anywhere">{[customer.vat_tin && `${t("finance.word.vatTin")} ${customer.vat_tin}`, customer.phone].filter(Boolean).join(" · ")}</p>
                  <p className="text-muted-foreground wrap-anywhere">{nameOf(lang, { name_en: customer.address_en, name_km: customer.address_km })}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    set({ customer_id: "" });
                    focusOn("invoice-customer");
                  }}
                >
                  {t("finance.form.change")}
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <SearchableSelect
                  id="invoice-customer"
                  className="h-9 w-auto min-w-48 flex-1"
                  ariaLabel={t("finance.word.customer")}
                  placeholder={t("finance.form.findCustomer")}
                  options={customers.map((c) => ({ value: String(c.id), label: bothNames(c) }))}
                  value=""
                  onChange={(customer_id) => set({ customer_id })}
                />
                {can("customers.manage") && (
                  <Button type="button" variant="outline" className="h-9" onClick={() => setAddingCustomer(true)}>
                    <UserPlus className="size-4" />
                    {t("finance.form.addCustomer")}
                  </Button>
                )}
              </div>
            )}
            {options.branches.length > 0 && (
              <FormField id="invoice-branch" label={t("common.field.branch")}>
                <select id="invoice-branch" required={options.branch_required} className={SELECT_CLASS} value={form.branch_id} onChange={(e) => set({ branch_id: e.target.value })}>
                  <option value="">{options.branch_required ? t("common.field.select") : t("finance.form.wholeCompany")}</option>
                  {options.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <ChoiceCards
              name="invoice-type"
              value={form.type}
              onChange={(type) => set({ type })}
              options={[
                { value: "vat", label: t("finance.type.vat"), help: t("finance.form.vatHelp") },
                { value: "commercial", label: t("finance.type.commercial"), help: t("finance.form.commercialHelp") },
              ]}
            />
          </FormSection>

          <FormSection
            icon={Package}
            tone="from-amber-500 to-orange-500"
            title={`2. ${t("finance.form.itemsSection")}`}
            hint={t("finance.form.itemsHint")}
            aside={
              <select aria-label={t("common.field.currency")} className={SELECT_CLASS} value={form.currency} onChange={(e) => set({ currency: e.target.value as Currency })}>
                <option value="USD">USD ($)</option>
                <option value="KHR">KHR (៛)</option>
              </select>
            }
          >
            <div className="@container flex flex-col gap-2">
              <InvoiceLineHeader currency={form.currency} />
              {lines.map((line, i) => (
                <InvoiceLineRow
                  key={line.key}
                  line={line}
                  number={i + 1}
                  currency={form.currency}
                  vat={form.type === "vat"}
                  total={totals?.items[i]}
                  autoFocus={line.key === focusLine}
                  onChange={(changes) => setLine(line.key, changes)}
                  onRemove={() => removeLine(line.key)}
                  onEnter={() => nextLine(i)}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {options.items.length > 0 && (
                <SearchableSelect
                  // A new box after each pick, so it is empty and ready for the next one.
                  key={lines.map((line) => line.finance_item_id).join()}
                  className="h-9 w-auto min-w-48 flex-1"
                  ariaLabel={t("finance.form.savedItem")}
                  placeholder={t("finance.form.savedItem")}
                  options={options.items.map((item) => ({ value: String(item.id), label: `${bothNames(item)} · ${money(item.unit_price, item.currency)}` }))}
                  value=""
                  onChange={addSavedItem}
                />
              )}
              <Button type="button" variant="outline" className="h-9" onClick={() => addLine()}>
                <Plus className="size-4" />
                {t("finance.form.addLine")}
              </Button>
            </div>
          </FormSection>

          <FormSection icon={CalendarDays} tone="from-indigo-500 to-violet-500" title={`3. ${t("finance.form.whenSection")}`} hint={t("finance.form.whenHint")}>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <FormField id="invoice-issue" label={t("finance.word.issueDate")}>
                <Input id="invoice-issue" className="h-9" required type="date" value={form.issue_date} onChange={(e) => set({ issue_date: e.target.value, due_date: e.target.value > form.due_date ? e.target.value : form.due_date })} />
              </FormField>
              <FormField id="invoice-due" label={t("finance.word.dueDate")}>
                <Input id="invoice-due" className="h-9" required type="date" min={form.issue_date} value={form.due_date} onChange={(e) => set({ due_date: e.target.value })} />
                <div className="flex flex-wrap gap-1.5">
                  {dueChoices.map((days) => {
                    const date = form.issue_date && addDays(form.issue_date, days);
                    const chosen = date !== "" && date === form.due_date;
                    return (
                      <button
                        key={days}
                        type="button"
                        aria-pressed={chosen}
                        disabled={!date}
                        onClick={() => set({ due_date: date })}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                          chosen ? "border-primary bg-primary/10 font-medium text-primary" : "border-border text-muted-foreground hover:bg-muted/50",
                        )}
                      >
                        {days === 0 ? t("finance.form.sameDay") : t("finance.form.inDays", { n: days })}
                      </button>
                    );
                  })}
                </div>
              </FormField>
            </div>

            <Fold title={t("finance.form.taxSection")} summary={taxSummary} open={taxOpen} onToggle={() => setTaxOpen(!taxOpen)}>
              <div className={cn("grid items-end gap-4", form.type === "vat" ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
                <FormField id="invoice-rate" label={t("finance.word.exchangeRate")}>
                  <Input id="invoice-rate" className="h-9" required type="number" min="1000" max="20000" step="0.01" inputMode="decimal" value={form.exchange_rate} onChange={(e) => set({ exchange_rate: e.target.value })} />
                </FormField>
                <FormField id="invoice-rate-date" label={t("finance.form.rateDate")}>
                  <Input id="invoice-rate-date" className="h-9" required type="date" value={form.exchange_rate_date} onChange={(e) => set({ exchange_rate_date: e.target.value })} />
                </FormField>
                {form.type === "vat" && (
                  <FormField id="invoice-vat" label={t("finance.form.vatRate")}>
                    <Input id="invoice-vat" className="h-9" required type="number" min="0" max="100" step="0.01" inputMode="decimal" value={form.vat_rate} onChange={(e) => set({ vat_rate: e.target.value })} />
                  </FormField>
                )}
              </div>
              {form.type === "vat" && <ToggleRow id="invoice-inclusive" label={t("finance.form.includeVat")} hint={t("finance.form.includeVatHint")} checked={form.prices_include_vat} onChange={(prices_include_vat) => set({ prices_include_vat })} />}
            </Fold>

            <Fold title={t("finance.form.moreSection")} summary={moreSummary} open={moreOpen} onToggle={() => setMoreOpen(!moreOpen)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="invoice-discount" label={t("finance.form.invoiceDiscount")}>
                  <DiscountInput id="invoice-discount" type={form.discount_type} value={form.discount_value} currency={form.currency} onChange={set} />
                </FormField>
                <FormField id="invoice-about" label={`${t("finance.form.about")} ${t("common.field.optional")}`}>
                  <Input id="invoice-about" className="h-9" maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} />
                </FormField>
                <FormField id="invoice-terms" label={`${t("finance.form.terms")} ${t("common.field.optional")}`}>
                  <Textarea id="invoice-terms" maxLength={500} value={form.payment_terms} onChange={(e) => set({ payment_terms: e.target.value })} />
                </FormField>
                <FormField id="invoice-notes" label={`${t("common.field.notes")} ${t("common.field.optional")}`}>
                  <Textarea id="invoice-notes" maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
                </FormField>
              </div>
            </Fold>
          </FormSection>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-0">
          <Card className="gap-3 px-5 py-5">
            {totals ? (
              <dl className="flex flex-col gap-2 text-sm" aria-live="polite">
                <TotalRow label={t("finance.form.subtotal")} value={money(totals.subtotal, form.currency)} />
                {Number(totals.invoice_discount) > 0 && <TotalRow label={t("finance.form.discount")} value={`-${money(totals.invoice_discount, form.currency)}`} />}
                {form.type === "vat" && <TotalRow label={`${t("finance.form.vat")} (${Number(form.vat_rate)}%)`} value={money(totals.vat_amount, form.currency)} />}
                <div className="mt-1 border-t border-border pt-3">
                  <TotalRow strong label={t("finance.word.total")} value={money(totals.total, form.currency)} />
                  <p className="text-right text-muted-foreground tabular-nums">{form.currency === "USD" ? money(totals.total_khr, "KHR") : money(totals.total_usd, "USD")}</p>
                </div>
              </dl>
            ) : (
              <p className={cn("text-sm", totalsError ? "text-destructive" : "text-muted-foreground")}>{totalsError ?? t("finance.form.waiting")}</p>
            )}
            <div className="border-t border-border pt-3 text-sm">
              <p className="mb-1.5 font-medium">{t(complete ? "finance.form.allFilled" : "finance.form.stillNeeded")}</p>
              <ul className="flex flex-col gap-1.5">
                {checks.map((check) => (
                  <li key={check.label} className="flex items-center gap-2">
                    {check.done ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
                    {check.done ? (
                      <span className="text-muted-foreground">{check.label}</span>
                    ) : (
                      <button type="button" onClick={check.go} className="rounded text-left font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                        {check.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </Card>
          {warnings.length > 0 && (
            <Alert variant="warning" title={t("finance.form.vatWarning")}>
              <ul className="list-disc pl-4">
                {warnings.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-border bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        {errors.length > 0 && (
          <Alert variant="destructive">
            {errors.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-muted-foreground max-sm:basis-full">
            {t("finance.word.total")} <span className="ml-1 text-lg font-semibold text-foreground tabular-nums">{totals ? money(totals.total, form.currency) : "–"}</span>
          </p>
          <DialogClose render={<Button type="button" variant="ghost" className="max-sm:hidden" />}>{t("common.action.cancel")}</DialogClose>
          <Button type="submit" value="draft" variant="outline" className="max-sm:h-11 max-sm:flex-1" disabled={saving || !complete}>
            {t("finance.form.saveDraft")}
          </Button>
          {can("invoices.issue") && (
            <Button type="submit" value="issue" className="max-sm:h-11 max-sm:flex-1" disabled={saving || !complete || !totals}>
              {t("finance.form.issueNow")}
            </Button>
          )}
        </div>
      </div>

      {addingCustomer && (
        <CustomerDialog
          customer={null}
          onClose={() => setAddingCustomer(false)}
          onSaved={(added) => {
            setCustomers((now) => [...now, added]);
            set({ customer_id: String(added.id) });
          }}
        />
      )}
    </form>
  );
}

/** Puts the cursor in a box that may only appear with the next draw. */
function focusOn(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

/** Settings that are usually right already: one line saying what they are, opened to change them. */
function Fold({ title, summary, open, onToggle, children }: { title: string; summary: (string | false)[]; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="rounded-lg border border-border">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          {!open && <span className="block truncate text-xs text-muted-foreground">{summary.filter(Boolean).join(" · ") || t("finance.form.nothingAdded")}</span>}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="flex flex-col gap-4 border-t border-border p-3">{children}</div>}
    </div>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex items-baseline justify-between gap-3 text-lg font-semibold" : "flex justify-between gap-3"}>
      <dt className={strong ? "" : "text-muted-foreground"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
