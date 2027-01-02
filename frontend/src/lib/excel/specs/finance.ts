import {
  api,
  type Currency,
  type Customer,
  type CustomerInput,
  type FinanceItem,
  type FinanceReport,
  type FinanceItemInput,
  type InvoiceOptions,
  type InvoiceRow,
  type InvoiceType,
  type PaymentMethod,
  type PaymentRow,
  type ReportInvoice,
  type ReportPayment,
} from "@/lib/api";
import { downloadSheet, downloadWorkbook, today, type SheetColumn } from "@/lib/excel";
import { Lookup, optionLabel, RowError, yesNo, type ImportSpec } from "@/lib/excel/import";
import { newClientKey } from "@/lib/finance/format";
import { translateNow } from "@/lib/i18n";

/*
 * Excel for Finance. An import only adds: what is already here stays as it is.
 * Old invoices can bring what was already paid with them; for invoices that are
 * here already, the same file on the Payments page records it.
 */

const CUSTOMER_KINDS = [
  { value: "company", label: "Company" },
  { value: "individual", label: "Individual" },
];
const ITEM_KINDS = [
  { value: "product", label: "Product" },
  { value: "service", label: "Service" },
];
const CURRENCIES = [
  { value: "USD", label: "USD", aliases: ["dollar", "dollars"] },
  { value: "KHR", label: "KHR", aliases: ["riel", "riels"] },
];
const INVOICE_TYPES = [
  { value: "vat", label: "VAT invoice" },
  { value: "commercial", label: "Commercial invoice" },
];
const INVOICE_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "issued", label: "Issued" },
  { value: "partly_paid", label: "Partly paid" },
  { value: "paid", label: "Paid" },
  { value: "cancelled", label: "Cancelled" },
];
const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "khqr", label: "KHQR" },
];

/** "Paid + Cancelled" when a cancelled invoice kept its money. */
const invoiceStatus = (i: Pick<InvoiceRow, "status" | "paid_before_cancelling">) =>
  [i.paid_before_cancelling, i.status].filter(Boolean).map((status) => optionLabel(INVOICE_STATUSES, status)).join(" + ");

const MONEY = "#,##0.00";
/** Money arrives as text; Excel needs a number to add it up. */
const amount = (value: string) => Number(value);

/** At least one of the two names, or the row can't be saved. */
function requireName(row: { has: (key: string) => boolean }) {
  if (!row.has("name_en") && !row.has("name_km")) throw new RowError(translateNow("app.excelSpecs.row.financeName"));
}

/** Every page of a server-paged list, not just the one on screen. */
async function everyPage<T extends { id: number }>(load: (page: number) => Promise<{ data: T[]; last_page?: number }>): Promise<T[]> {
  // By id: a record added while this runs pushes the others down, so one can come back twice.
  const rows = new Map<number, T>();
  for (let page = 1, last = 1; page <= last; page++) {
    const result = await load(page);
    result.data.forEach((row) => rows.set(row.id, row));
    last = result.last_page ?? 1;
  }
  return [...rows.values()];
}

// ──────────────────────────── Customers ─────────────────────────────

export async function exportCustomers(): Promise<string> {
  const filename = `customers-${today()}.xlsx`;
  await downloadSheet(filename, {
    name: "Customers",
    rows: await api.finance.customers.list(),
    columns: [
      { header: "Name (English)", value: (c) => c.name_en },
      { header: "Name (Khmer)", value: (c) => c.name_km },
      { header: "Type", value: (c) => optionLabel(CUSTOMER_KINDS, c.kind) },
      { header: "VAT TIN", value: (c) => c.vat_tin },
      { header: "Contact (English)", value: (c) => c.contact_en },
      { header: "Contact (Khmer)", value: (c) => c.contact_km },
      { header: "Phone", value: (c) => c.phone },
      { header: "Email", value: (c) => c.email },
      { header: "Address (English)", value: (c) => c.address_en },
      { header: "Address (Khmer)", value: (c) => c.address_km },
      { header: "Notes", value: (c) => c.notes },
      { header: "Active", value: (c) => yesNo(c.is_active) },
      { header: "Invoices", value: (c) => c.invoices_count ?? 0, type: "number" },
    ],
  });
  return filename;
}

export const customerImport: ImportSpec<{ customers: Lookup<Customer> }> = {
  noun: { one: "customer", many: "customers" },
  templateFile: "customers",
  matching: "app.excelSpecs.matching.customers",
  notes: [
    "Fill in the English name, the Khmer name, or both.",
    "Keep the first 0 of a phone number: format the cell as Text, or type an apostrophe before it ('012345678).",
  ],
  fields: [
    { key: "name_en", header: "Name (English)", hint: "As printed on the invoice. Needed if there is no Khmer name.", example: "Sovanna Trading Co., Ltd." },
    { key: "name_km", header: "Name (Khmer)", hint: "As printed on the invoice. Needed if there is no English name.", example: "សុវណ្ណា ត្រេឌីង" },
    { key: "kind", header: "Type", options: CUSTOMER_KINDS, hint: "Company or Individual. Blank means Company.", example: "Company" },
    { key: "vat_tin", header: "VAT TIN", hint: "The customer's tax number, needed on a VAT invoice.", example: "K001-123456789" },
    { key: "contact_en", header: "Contact (English)", hint: "The person to talk to, optional.", example: "Sok Dara" },
    { key: "contact_km", header: "Contact (Khmer)", hint: "The same person in Khmer, optional.", example: "សុខ ដារ៉ា" },
    { key: "phone", header: "Phone", hint: "Optional. Keep the first 0.", example: "012 345 678" },
    { key: "email", header: "Email", type: "email", hint: "Optional.", example: "accounts@example.com" },
    { key: "address_en", header: "Address (English)", hint: "Optional.", example: "St. 271, Phnom Penh" },
    { key: "address_km", header: "Address (Khmer)", hint: "Optional.", example: "ផ្លូវ 271 ភ្នំពេញ" },
    { key: "notes", header: "Notes", hint: "For your own staff, optional.", example: "Pays at the end of the month" },
    { key: "is_active", header: "Active", type: "boolean", hint: "Yes or No. No hides the customer when writing an invoice. Blank means Yes.", example: "Yes" },
  ],
  load: async () => ({ customers: new Lookup(await api.finance.customers.list(), [(c) => c.vat_tin, (c) => c.name_en, (c) => c.name_km], "customer") }),
  save: async (row, ctx) => {
    requireName(row);
    // Customers added by earlier rows are in here too, so one listed twice is added once.
    if (["vat_tin", "name_en", "name_km"].some((key) => ctx.customers.find(row.text(key)))) return "skipped";

    const text = (key: string) => row.text(key) ?? null;
    const input: CustomerInput = {
      kind: (row.text("kind") as CustomerInput["kind"] | undefined) ?? "company",
      name_en: text("name_en"),
      name_km: text("name_km"),
      contact_en: text("contact_en"),
      contact_km: text("contact_km"),
      phone: text("phone"),
      email: text("email"),
      address_en: text("address_en"),
      address_km: text("address_km"),
      vat_tin: text("vat_tin"),
      notes: text("notes"),
      is_active: row.flag("is_active") ?? true,
    };
    ctx.customers.add(await api.finance.customers.create(input));
    return "created";
  },
};

// ─────────────────────── Products and services ──────────────────────

export async function exportFinanceItems(): Promise<string> {
  const filename = `products-services-${today()}.xlsx`;
  await downloadSheet(filename, {
    name: "Products and services",
    rows: await api.finance.items.list(),
    columns: [
      { header: "Name (English)", value: (i) => i.name_en },
      { header: "Name (Khmer)", value: (i) => i.name_km },
      { header: "Type", value: (i) => optionLabel(ITEM_KINDS, i.kind) },
      { header: "Price", value: (i) => amount(i.unit_price), type: "number", format: "#,##0.00##" },
      { header: "Currency", value: (i) => i.currency },
      { header: "Unit", value: (i) => i.unit },
      { header: "VAT applies", value: (i) => yesNo(i.taxable) },
      { header: "Active", value: (i) => yesNo(i.is_active) },
    ],
  });
  return filename;
}

// The same product sold by the can and by the case is two items with two prices.
const withUnit = (name: string | null | undefined, unit: string | null | undefined) => (name ? `${name} | ${unit ?? ""}` : undefined);

export const financeItemImport: ImportSpec<{ items: Lookup<FinanceItem> }> = {
  noun: { one: "product or service", many: "products and services" },
  templateFile: "products-services",
  matching: "app.excelSpecs.matching.financeItems",
  notes: ["Fill in the English name, the Khmer name, or both."],
  fields: [
    { key: "name_en", header: "Name (English)", hint: "As printed on the invoice. Needed if there is no Khmer name.", example: "Drinking water" },
    { key: "name_km", header: "Name (Khmer)", hint: "As printed on the invoice. Needed if there is no English name.", example: "ទឹកសុទ្ធ" },
    { key: "kind", header: "Type", options: ITEM_KINDS, hint: "Product or Service. Blank means Product.", example: "Product" },
    {
      key: "unit_price",
      header: "Price",
      type: "number",
      required: true,
      hint: "The price of one unit, up to 4 decimals.",
      example: "2.50",
      validate: (text) => (Number(text.replace(/,/g, "")) < 0 ? translateNow("app.excelSpecs.row.cantBeNegative", { field: "Price" }) : null),
    },
    { key: "currency", header: "Currency", options: CURRENCIES, required: true, hint: "USD or KHR.", example: "USD" },
    { key: "unit", header: "Unit", hint: "What one is, optional.", example: "case" },
    { key: "taxable", header: "VAT applies", type: "boolean", hint: "Yes or No. Blank means Yes.", example: "Yes" },
    { key: "is_active", header: "Active", type: "boolean", hint: "Yes or No. No hides it when writing an invoice. Blank means Yes.", example: "Yes" },
  ],
  load: async () => ({ items: new Lookup(await api.finance.items.list(), [(i) => withUnit(i.name_en, i.unit), (i) => withUnit(i.name_km, i.unit)], "item") }),
  save: async (row, ctx) => {
    requireName(row);
    if (["name_en", "name_km"].some((key) => ctx.items.find(withUnit(row.text(key), row.text("unit"))))) return "skipped";

    const input: FinanceItemInput = {
      kind: (row.text("kind") as FinanceItemInput["kind"] | undefined) ?? "product",
      name_en: row.text("name_en") ?? null,
      name_km: row.text("name_km") ?? null,
      unit: row.text("unit") ?? null,
      unit_price: row.text("unit_price") ?? "",
      currency: row.text("currency") as FinanceItemInput["currency"],
      taxable: row.flag("taxable") ?? true,
      is_active: row.flag("is_active") ?? true,
    };
    ctx.items.add(await api.finance.items.create(input));
    return "created";
  },
};

// ─────────────────────── Invoices and payments ──────────────────────

/** Every invoice the page's tab, search and filters match. */
export async function exportInvoices(filters: Record<string, string>): Promise<string> {
  const filename = `invoices-${today()}.xlsx`;
  await downloadSheet<InvoiceRow>(filename, {
    name: "Invoices",
    rows: await everyPage((page) => api.finance.invoices.list({ ...filters, page, per_page: 100 })),
    columns: [
      { header: "Invoice number", value: (i) => i.number },
      { header: "Type", value: (i) => optionLabel(INVOICE_TYPES, i.type) },
      { header: "Status", value: invoiceStatus },
      { header: "Overdue", value: (i) => yesNo(i.is_overdue) },
      { header: "Issue date", value: (i) => i.issue_date, type: "date" },
      { header: "Due date", value: (i) => i.due_date, type: "date" },
      { header: "Customer (English)", value: (i) => i.customer.name_en },
      { header: "Customer (Khmer)", value: (i) => i.customer.name_km },
      { header: "Branch", value: (i) => i.branch },
      { header: "Currency", value: (i) => i.currency },
      { header: "VAT", value: (i) => amount(i.vat_amount), type: "number", format: MONEY },
      { header: "Total", value: (i) => amount(i.total), type: "number", format: MONEY },
      { header: "Paid", value: (i) => amount(i.amount_paid), type: "number", format: MONEY },
      { header: "Tax withheld", value: (i) => amount(i.amount_withheld), type: "number", format: MONEY },
      // A draft isn't owed yet, as on the page.
      { header: "Balance", value: (i) => (i.status === "draft" ? null : amount(i.balance)), type: "number", format: MONEY },
    ],
  });
  return filename;
}

const notNegative = (field: string) => (text: string) =>
  Number(text.replace(/,/g, "")) < 0 ? translateNow("app.excelSpecs.row.cantBeNegative", { field }) : null;

/** One column holds either language; the invoice prints each in its own place. */
const inItsLanguage = (text: string | null) =>
  text && /[\u1780-\u17ff]/.test(text) ? { description: null, description_km: text } : { description: text, description_km: null };

const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

type InvoiceCtx = { options: InvoiceOptions; customers: Lookup<InvoiceOptions["customers"][number]>; branches: Lookup<InvoiceOptions["branches"][number]> };

export const invoiceImport: ImportSpec<InvoiceCtx> = {
  noun: { one: "invoice", many: "invoices" },
  templateFile: "invoices",
  matching: "app.excelSpecs.matching.invoices",
  groupBy: "number",
  notes: [
    "Import your customers first: every customer named here must already be in Customers.",
    "One row per product. An invoice with 3 products is 3 rows with the same Invoice number. Keep them all in the same file.",
    "Columns about the whole invoice (customer, dates, discount, paid…) can be filled in on its first row only.",
    "Fill in Invoice total to be safe: the invoice is refused if its products, discount and VAT don't come to that amount.",
    "An imported invoice is locked. A mistake means cancelling it, and its number can't be used again. Try one or two invoices first.",
    "See the Example sheet: invoice INV-2026-0101 has two products and is fully paid, INV-2026-0102 is not paid yet.",
  ],
  examples: [
    { number: "INV-2026-0101", customer: "Sovanna Trading Co., Ltd.", type: "VAT invoice", issue_date: "2026-11-01", due_date: "2026-11-15", currency: "USD", description: "Drinking water", quantity: 10, unit: "case", unit_price: 2.5, total: 49.5, paid_amount: 49.5, paid_on: "2026-11-10", paid_method: "Bank transfer" },
    { number: "INV-2026-0101", description: "Delivery", quantity: 1, unit: "trip", unit_price: 20 },
    { number: "INV-2026-0102", customer: "Mekong Cafe", type: "Commercial invoice", issue_date: "2026-11-03", currency: "USD", description: "Coffee beans", quantity: 2, unit: "kg", unit_price: 12, total: 24 },
  ],
  fields: [
    { key: "number", header: "Invoice number", required: true, hint: "The number already on the invoice. Repeat it on every row of the same invoice.", example: "INV-2026-0101" },
    { key: "customer", header: "Customer", required: true, shared: true, hint: "Name (English or Khmer) or VAT TIN, as in Customers.", example: "Sovanna Trading Co., Ltd.", aliases: ["Customer (English)"] },
    { key: "issue_date", header: "Issue date", type: "date", required: true, shared: true, hint: "The date on the invoice. Not in the future.", example: "2026-11-01" },
    { key: "description", header: "Product or service", required: true, hint: "What was sold, as printed on the invoice.", example: "Drinking water" },
    { key: "quantity", header: "Quantity", type: "number", hint: "Blank means 1.", example: "10", validate: notNegative("Quantity") },
    { key: "unit", header: "Unit", hint: "What one is, optional.", example: "case" },
    { key: "unit_price", header: "Unit price", type: "number", required: true, hint: "The price of one, up to 4 decimals.", example: "2.50", validate: notNegative("Unit price") },
    {
      key: "discount",
      header: "Discount %",
      type: "number",
      hint: "Discount on this product only, in percent. 10 means 10%.",
      example: "0",
      validate: (text) => notNegative("Discount %")(text) ?? (Number(text) > 100 ? translateNow("app.excelSpecs.row.invoiceDiscount") : null),
    },
    { key: "taxable", header: "VAT applies", type: "boolean", hint: "Yes or No, for this product. Blank means Yes.", example: "Yes" },
    { key: "currency", header: "Currency", options: CURRENCIES, required: true, shared: true, hint: "USD or KHR.", example: "USD" },
    { key: "type", header: "Type", options: INVOICE_TYPES, shared: true, hint: "VAT invoice or Commercial invoice (no VAT is added). Blank means Commercial invoice.", example: "VAT invoice" },
    { key: "due_date", header: "Due date", type: "date", shared: true, hint: "Blank means the issue date plus the due days in Finance Settings.", example: "2026-11-15" },
    { key: "vat_rate", header: "VAT rate %", type: "number", shared: true, hint: "For a VAT invoice. Blank means the rate in Finance Settings.", example: "10", validate: notNegative("VAT rate %") },
    { key: "prices_include_vat", header: "Prices include VAT", type: "boolean", shared: true, hint: "Yes if VAT is already inside the unit prices. Blank means No.", example: "No" },
    { key: "invoice_discount", header: "Invoice discount", type: "number", shared: true, hint: "An amount taken off the whole invoice, in its currency.", example: "0", validate: notNegative("Invoice discount") },
    { key: "exchange_rate", header: "Exchange rate", type: "number", shared: true, hint: "Riel for 1 dollar on that invoice. Blank means the rate in Finance Settings.", example: "4100", validate: notNegative("Exchange rate") },
    { key: "total", header: "Invoice total", type: "number", shared: true, hint: "The final total on the invoice, VAT included. Used to check the row, so nothing wrong gets locked.", example: "49.50", validate: notNegative("Invoice total") },
    { key: "paid_amount", header: "Already paid", type: "number", shared: true, hint: "How much the customer has paid so far, in the invoice's currency. Blank means nothing.", example: "49.50", validate: notNegative("Already paid") },
    { key: "paid_on", header: "Paid on", type: "date", shared: true, hint: "The date of the (last) payment. Needed with Already paid.", example: "2026-11-10" },
    { key: "paid_method", header: "Payment method", options: METHODS, shared: true, hint: "Cash, Bank transfer or KHQR. Needed with Already paid.", example: "Bank transfer" },
    { key: "branch", header: "Branch", shared: true, hint: "The branch that sold it, optional.", example: "Phnom Penh HQ" },
    { key: "notes", header: "Notes", shared: true, hint: "Printed on the invoice, optional.", example: "" },
  ],
  load: async () => {
    const options = await api.finance.options();
    return {
      options,
      customers: new Lookup(options.customers, [(c) => c.name_en, (c) => c.name_km, (c) => c.vat_tin], "customer"),
      branches: new Lookup(options.branches, [(b) => b.name], "branch"),
    };
  },
  choices: (ctx) => ({ customer: ctx.options.customers.map((c) => c.name_en ?? c.name_km ?? ""), branch: ctx.branches.names() }),
  save: async (row, ctx, _settings, rows) => {
    const { defaults, branch_required } = ctx.options;
    const branch = row.text("branch");
    const rate = row.text("exchange_rate") ?? defaults.default_exchange_rate;
    const issued = row.text("issue_date")!;
    if (!rate) throw new RowError(translateNow("app.excelSpecs.row.invoiceRate"));
    if (branch_required && !branch) throw new RowError(translateNow("app.excelSpecs.row.invoiceBranch"));

    const { created } = await api.finance.invoices.import({
      number: row.text("number")!,
      customer_id: ctx.customers.require(row.text("customer")!).id,
      branch_id: branch ? ctx.branches.require(branch).id : null,
      type: (row.text("type") as InvoiceType | undefined) ?? "commercial",
      currency: row.text("currency") as Currency,
      issue_date: issued,
      due_date: row.text("due_date") ?? addDays(issued, defaults.due_days),
      exchange_rate: rate,
      exchange_rate_date: issued,
      vat_rate: row.text("vat_rate") ?? defaults.vat_rate,
      prices_include_vat: row.flag("prices_include_vat") ?? false,
      discount_type: "fixed",
      discount_value: row.text("invoice_discount") ?? "0",
      description: null,
      payment_terms: null,
      notes: row.text("notes") ?? null,
      expected_total: row.text("total") ?? null,
      paid_amount: row.text("paid_amount") ?? null,
      paid_on: row.text("paid_on") ?? null,
      paid_method: (row.text("paid_method") as PaymentMethod | undefined) ?? null,
      items: rows.map((line) => ({
        finance_item_id: null,
        ...inItsLanguage(line.text("description") ?? null),
        quantity: line.text("quantity") ?? "1",
        unit: line.text("unit") ?? null,
        unit_price: line.text("unit_price")!,
        discount_type: "percent",
        discount_value: line.text("discount") ?? "0",
        taxable: line.flag("taxable") ?? true,
      })),
    });
    return created ? "created" : "skipped";
  },
};

/** Every payment the page's search and filters match. A reversal is its own row, below zero, so the column still adds up. */
export async function exportPayments(filters: Record<string, string>): Promise<string> {
  const filename = `payments-${today()}.xlsx`;
  await downloadSheet<PaymentRow>(filename, {
    name: "Payments",
    rows: await everyPage((page) => api.finance.payments.list({ ...filters, page, per_page: 100 })),
    columns: [
      { header: "Paid on", value: (p) => p.paid_on, type: "date" },
      { header: "Invoice number", value: (p) => p.invoice.number },
      { header: "Customer (English)", value: (p) => p.invoice.customer.name_en },
      { header: "Customer (Khmer)", value: (p) => p.invoice.customer.name_km },
      { header: "Method", value: (p) => optionLabel(METHODS, p.method) },
      { header: "Currency", value: (p) => p.currency },
      { header: "Amount", value: (p) => amount(p.amount), type: "number", format: MONEY },
      { header: "Exchange rate", value: (p) => amount(p.exchange_rate), type: "number", format: "#,##0.##" },
      { header: "Invoice currency", value: (p) => p.invoice.currency },
      { header: "Amount in invoice currency", value: (p) => amount(p.applied_amount), type: "number", format: MONEY },
      { header: "Tax withheld (invoice currency)", value: (p) => amount(p.withheld_amount), type: "number", format: MONEY },
      { header: "Status", value: (p) => (p.reverses_id ? "Reversal" : p.is_reversed ? "Reversed" : "Received") },
      { header: "Reference", value: (p) => p.reference },
      { header: "Received by", value: (p) => p.received_by },
      { header: "Recorded by", value: (p) => p.created_by_name },
      { header: "Reversal reason", value: (p) => p.reason },
      { header: "Notes", value: (p) => p.notes },
    ],
  });
  return filename;
}

/** The same money on the same day, the same way: already recorded. */
const samePayment = (invoiceId: number, paidOn: string, method: string, paid: string) => [invoiceId, paidOn, method, Number(paid)].join("|");

type PaymentCtx = { invoices: Lookup<InvoiceRow>; recorded: Set<string> };

export const paymentImport: ImportSpec<PaymentCtx> = {
  noun: { one: "payment", many: "payments" },
  templateFile: "payments",
  matching: "app.excelSpecs.matching.payments",
  notes: [
    "The invoice must already be in the system and issued.",
    "An invoice paid in parts has one row for each payment.",
    "The filled-in invoice template works here too: a row with only an invoice number (its second product, say) is left alone.",
    "A payment can't be edited afterwards, only reversed with a reason.",
  ],
  fields: [
    { key: "number", header: "Invoice number", required: true, hint: "As it is in the system.", example: "INV-2026-0101" },
    { key: "amount", header: "Amount paid", type: "number", aliases: ["Already paid"], hint: "In the invoice's currency. Blank means everything still owed.", example: "49.50", validate: notNegative("Amount paid") },
    { key: "paid_on", header: "Paid on", type: "date", hint: "The date the money came in. Not in the future.", example: "2026-11-10" },
    { key: "method", header: "Payment method", options: METHODS, hint: "Cash, Bank transfer or KHQR.", example: "Cash" },
    { key: "reference", header: "Reference", hint: "A bank or receipt number, optional.", example: "TRX-88213" },
  ],
  load: async () => {
    const [invoices, payments] = await Promise.all([
      everyPage((page) => api.finance.invoices.list({ page, per_page: 100 })),
      everyPage((page) => api.finance.payments.list({ page, per_page: 100 })),
    ]);
    return {
      invoices: new Lookup(invoices, [(i) => i.number], "invoice"),
      // Only what was here before this run: the same row twice in one file is two payments.
      recorded: new Set(payments.filter((p) => !p.is_reversed && !p.reverses_id).map((p) => samePayment(p.invoice_id, p.paid_on, p.method, p.applied_amount))),
    };
  },
  save: async (row, ctx) => {
    if (!["amount", "paid_on", "method"].some((key) => row.has(key))) return "skipped";
    const invoice = ctx.invoices.require(row.text("number")!);
    const paidOn = row.text("paid_on");
    const method = row.text("method") as PaymentMethod | undefined;
    if (!paidOn || !method) throw new RowError(translateNow("app.excelSpecs.row.paymentNeeds"));

    const paid = row.text("amount");
    if (invoice.status === "paid" || (paid && ctx.recorded.has(samePayment(invoice.id, paidOn, method, paid)))) return "skipped";

    await api.finance.invoices.pay(invoice.id, {
      paid_on: paidOn,
      method,
      currency: invoice.currency,
      // Asked again, because an earlier row may have paid part of it.
      amount: paid ?? (await api.finance.invoices.get(invoice.id)).balance,
      exchange_rate: null,
      withheld_amount: "0",
      reference: row.text("reference") ?? null,
      received_by: null,
      notes: "Imported from Excel",
      client_key: newClientKey(),
    });
    return "created";
  },
};

// ─────────────────────────── The report ─────────────────────────────

const AGING = [
  ["current", "Not due yet"],
  ["days_30", "1-30 days late"],
  ["days_60", "31-60 days late"],
  ["days_90", "61-90 days late"],
  ["older", "More than 90 days late"],
] as const;

/** The finance report as one workbook: the summary first, then a sheet per list. Totals come from the server. */
export async function exportFinanceReport(report: FinanceReport, scope: string): Promise<string> {
  const filename = `finance-report-${report.from}-to-${report.to}-${report.currency}.xlsx`;
  const format = report.currency === "KHR" ? "#,##0" : MONEY;
  const cash = <T>(header: string, value: (row: T) => string | null): SheetColumn<T> => ({ header: `${header} (${report.currency})`, value, type: "number", format });
  const name = (of: { name_en: string | null; name_km: string | null }) => of.name_en || of.name_km;

  await downloadWorkbook(filename, (book) => {
    const summary = book.chartSheet("Summary");
    summary.block({
      title: "Finance report",
      columns: [
        { header: "About", value: (r) => r[0], width: 30 },
        { header: "", value: (r) => r[1] },
      ],
      rows: [
        ["Dates", `${report.from} to ${report.to}`],
        ["Currency", report.currency],
        ["Covers", scope],
      ],
    });
    const totals = (title: string, rows: (readonly [string, string])[]) =>
      summary.block({ title, columns: [{ header: "Item", value: (r) => r[0] }, cash("Amount", (r: readonly [string, string]) => r[1])], rows });
    totals("Totals", [
      ["Invoiced", report.invoiced],
      ["VAT billed (part of invoiced)", report.vat],
      ["Money received", report.received],
      ["Tax kept back by customers", report.withheld],
      [`Still owed on ${report.today}`, report.outstanding],
      [`Overdue on ${report.today}`, report.overdue],
    ]);
    totals("How late is the unpaid money", AGING.map(([key, label]) => [label, report.aging[key]]));
    if (report.methods.length) totals("Money received by method", report.methods.map((m) => [optionLabel(METHODS, m.method) ?? m.method, m.received]));
    summary.block({
      title: "Last 6 months",
      columns: [{ header: "Month", value: (m) => m.month }, cash("Invoiced", (m: FinanceReport["months"][number]) => m.invoiced), cash("Received", (m: FinanceReport["months"][number]) => m.received)],
      rows: report.months,
    });

    type CustomerRow = Omit<FinanceReport["by_customer"][number], "id">;
    book.sheet<CustomerRow>({
      name: "By customer",
      columns: [
        { header: "Customer", value: name },
        { header: "Customer (Khmer)", value: (c) => c.name_km },
        { header: "Invoices", value: (c) => c.invoices, type: "number" },
        cash("Invoiced", (c: CustomerRow) => c.invoiced),
        cash("Received", (c: CustomerRow) => c.received),
        cash("Still owed", (c: CustomerRow) => c.outstanding),
      ],
      rows: report.by_customer,
      footer: [{ name_en: "Total", name_km: null, invoices: report.by_customer.reduce((sum, c) => sum + c.invoices, 0), invoiced: report.invoiced, received: report.received, outstanding: report.outstanding }],
    });

    if (report.unpaid) {
      book.sheet({
        name: "Still owed",
        columns: [
          { header: "Invoice number", value: (i) => i.number },
          { header: "Customer", value: (i) => name(i.customer) },
          { header: "Issue date", value: (i) => i.issue_date, type: "date" },
          { header: "Due date", value: (i) => i.due_date, type: "date" },
          { header: "Days late", value: (i) => i.days_late, type: "number" },
          cash("Total", (i: ReportInvoice) => i.total),
          cash("Balance", (i: ReportInvoice) => i.balance),
        ],
        rows: report.unpaid,
      });
    }
    if (report.invoices) {
      book.sheet({
        name: "Invoices",
        columns: [
          { header: "Invoice number", value: (i) => i.number },
          { header: "Customer", value: (i) => name(i.customer) },
          { header: "Type", value: (i) => optionLabel(INVOICE_TYPES, i.type) },
          { header: "Issue date", value: (i) => i.issue_date, type: "date" },
          { header: "Due date", value: (i) => i.due_date, type: "date" },
          { header: "Status", value: invoiceStatus },
          cash("VAT", (i: ReportInvoice) => i.vat_amount),
          cash("Total", (i: ReportInvoice) => i.total),
          cash("Balance", (i: ReportInvoice) => i.balance),
        ],
        rows: report.invoices,
      });
    }
    if (report.payments) {
      book.sheet({
        name: "Payments",
        columns: [
          { header: "Paid on", value: (p) => p.paid_on, type: "date" },
          { header: "Invoice number", value: (p) => p.number },
          { header: "Customer", value: (p) => name(p.customer) },
          { header: "Payment method", value: (p) => optionLabel(METHODS, p.method) },
          { header: "Reference", value: (p) => p.reference },
          { header: "Reversal", value: (p) => yesNo(p.reverses_id !== null) },
          cash("Received", (p: ReportPayment) => p.applied_amount),
          cash("Tax kept back", (p: ReportPayment) => p.withheld_amount),
        ],
        rows: report.payments,
      });
    }
  });
  return filename;
}
