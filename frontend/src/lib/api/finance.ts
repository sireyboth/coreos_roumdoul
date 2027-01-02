// Finance: customers, saved products and services, invoices, payments received, settings.
// Money arrives as text ("12.50") and is worked out by the server only; show it with lib/finance/format.ts.

import { request } from "./client";
import type { Paginated } from "./client";

export type Currency = "USD" | "KHR";
export type InvoiceType = "vat" | "commercial";
export type InvoiceStatus = "draft" | "issued" | "partly_paid" | "paid" | "cancelled";
/** What lists can be filtered by: overdue and open are worked out, not stored. */
export type InvoiceFilter = InvoiceStatus | "overdue" | "open";
export type PaymentMethod = "cash" | "bank_transfer" | "khqr";
export type DiscountType = "percent" | "fixed";

/** Anything named in English, Khmer or both. */
export type TwoNames = { name_en: string | null; name_km: string | null };

export type CustomerInput = TwoNames & {
  kind: "company" | "individual";
  contact_en: string | null;
  contact_km: string | null;
  phone: string | null;
  email: string | null;
  address_en: string | null;
  address_km: string | null;
  vat_tin: string | null;
  notes: string | null;
  is_active?: boolean;
};
export type Customer = CustomerInput & { id: number; is_active: boolean; has_logo: boolean; invoices_count?: number; logo?: string | null };

export type FinanceItemInput = TwoNames & {
  kind: "product" | "service";
  unit: string | null;
  unit_price: string;
  currency: Currency;
  taxable: boolean;
  is_active?: boolean;
};
export type FinanceItem = FinanceItemInput & { id: number; is_active: boolean };

export type InvoiceLineInput = {
  finance_item_id: number | null;
  description: string | null;
  description_km: string | null;
  quantity: string;
  unit: string | null;
  unit_price: string;
  discount_type: DiscountType;
  discount_value: string;
  taxable: boolean;
};

/** The part of an invoice its totals depend on. */
export type InvoiceMoneyInput = {
  type: InvoiceType;
  currency: Currency;
  exchange_rate: string;
  vat_rate: string;
  prices_include_vat: boolean;
  discount_type: DiscountType;
  discount_value: string;
  items: InvoiceLineInput[];
};

export type InvoiceInput = InvoiceMoneyInput & {
  customer_id: number;
  branch_id: number | null;
  issue_date: string;
  due_date: string;
  exchange_rate_date: string;
  description: string | null;
  payment_terms: string | null;
  notes: string | null;
  /** The same key sent twice makes one invoice. */
  client_key?: string;
};

/** An invoice sent before the company used this system. Amounts are in the invoice's currency. */
export type InvoiceImport = Omit<InvoiceInput, "client_key"> & {
  number: string;
  /** Refused if the lines don't add up to it. */
  expected_total: string | null;
  paid_amount: string | null;
  paid_on: string | null;
  paid_method: PaymentMethod | null;
};

export type InvoiceTotals = {
  gross: string;
  item_discount: string;
  subtotal: string;
  invoice_discount: string;
  vat_amount: string;
  total: string;
  total_usd: string;
  total_khr: string;
};
export type InvoiceLineTotals = { gross: string; discount: string; total: string };

export type InvoiceRow = {
  id: number;
  number: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  currency: Currency;
  vat_amount: string;
  total: string;
  balance: string;
  amount_paid: string;
  amount_withheld: string;
  issue_date: string;
  due_date: string;
  is_overdue: boolean;
  /** Only on a cancelled invoice whose money was not given back: shown beside "Cancelled". */
  paid_before_cancelling: "paid" | "partly_paid" | null;
  branch_id: number | null;
  branch: string | null;
  customer: TwoNames & { id: number };
};

export type Payment = {
  id: number;
  invoice_id: number;
  /** Set on a reversal: the payment it undoes. Its amounts are below zero. */
  reverses_id: number | null;
  is_reversed: boolean;
  paid_on: string;
  method: PaymentMethod;
  currency: Currency;
  amount: string;
  exchange_rate: string;
  /** What it was worth in the invoice's currency. */
  applied_amount: string;
  withheld_amount: string;
  reference: string | null;
  received_by: string | null;
  notes: string | null;
  reason: string | null;
  created_by_name: string | null;
};
export type PaymentRow = Payment & { invoice: { id: number; number: string; currency: Currency; customer: TwoNames } };

export type Invoice = InvoiceRow &
  InvoiceTotals &
  Omit<InvoiceInput, "items" | "client_key"> & {
    items: (InvoiceLineInput & InvoiceLineTotals & { id: number })[];
    issued_at: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    created_by_name: string | null;
    /** null = this person may not see payments. */
    payments: Payment[] | null;
  };

export type PaymentInput = {
  paid_on: string;
  method: PaymentMethod;
  currency: Currency;
  amount: string;
  exchange_rate: string | null;
  withheld_amount: string;
  reference: string | null;
  received_by: string | null;
  notes: string | null;
  client_key: string;
};

export type InvoiceField =
  | "logo" | "seller_address" | "seller_contact" | "seller_tin"
  | "customer" | "customer_address" | "customer_phone" | "customer_tin"
  | "khmer_date" | "due_date" | "unit" | "item_discount" | "second_currency" | "exchange_rate"
  | "terms" | "notes" | "signatures" | "barcode" | "qr";

/** How new invoices look. */
export type InvoiceLook = { template_code: string; accent: string; language: "both" | "km" | "en"; hidden_fields: InvoiceField[] };

export type FinanceSettingsInput = TwoNames & {
  address_en: string | null;
  address_km: string | null;
  phone: string | null;
  email: string | null;
  vat_tin: string | null;
  default_currency: Currency;
  default_exchange_rate: string | null;
  vat_rate: string;
  due_days: number;
  payment_terms: string | null;
  notes: string | null;
  number_prefix: string | null;
  number_padding: number;
  number_yearly: boolean;
  next_number?: number;
};
export type FinanceSettings = FinanceSettingsInput &
  InvoiceLook & {
    logo: string | null;
    next_number: number;
    next_number_preview: string;
    templates: (TwoNames & { code: string })[];
    fields: InvoiceField[];
  };

/** What the invoice form starts from. */
export type InvoiceOptions = {
  customers: (Pick<Customer, "id" | "kind" | "phone" | "vat_tin" | "address_en" | "address_km"> & TwoNames)[];
  items: FinanceItem[];
  branches: { id: number; name: string }[];
  branch_required: boolean;
  today: string;
  next_number: string;
  defaults: Pick<FinanceSettings, "name_en" | "name_km" | "vat_tin" | "address_en" | "address_km" | "default_currency" | "default_exchange_rate" | "vat_rate" | "due_days" | "payment_terms" | "notes" | "hidden_fields">;
};

export type FinanceOverview = {
  currency: Currency;
  from: string;
  to: string;
  invoiced: string;
  received: string;
  withheld: string;
  outstanding: string;
  overdue: string;
  overdue_count: number;
  counts: Record<InvoiceStatus | "overdue", number>;
  months: { month: string; invoiced: string; received: string }[];
  customers: (TwoNames & { id: number })[];
};

export type ReportInvoice = Pick<InvoiceRow, "id" | "number" | "type" | "status" | "vat_amount" | "total" | "balance" | "issue_date" | "due_date" | "is_overdue" | "paid_before_cancelling"> & {
  days_late: number;
  customer: TwoNames;
};
export type ReportPayment = {
  id: number;
  paid_on: string;
  number: string | null;
  customer: TwoNames;
  method: PaymentMethod;
  reference: string | null;
  reverses_id: number | null;
  /** In the report's currency, whatever the customer paid with. */
  applied_amount: string;
  withheld_amount: string;
};

/** The overview with what is behind it. A list is null when this person may not see it. */
export type FinanceReport = Omit<FinanceOverview, "customers"> & {
  today: string;
  vat: string;
  aging: Record<"current" | "days_30" | "days_60" | "days_90" | "older", string>;
  methods: { method: PaymentMethod; received: string }[];
  by_customer: (TwoNames & { id: number; invoices: number; invoiced: string; received: string; outstanding: string })[];
  unpaid: ReportInvoice[] | null;
  invoices: ReportInvoice[] | null;
  payments: ReportPayment[] | null;
};

type Filters = Record<string, string | number | undefined>;

function query(filters: Filters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text && `?${text}`;
}

const send = (method: string, body: unknown = {}) => ({ method, body: JSON.stringify(body) });

function logoForm(file: File): RequestInit {
  const body = new FormData();
  body.append("logo", file);
  return { method: "POST", body };
}

const BASE = "/api/finance";

export const financeApi = {
  finance: {
    overview: (filters: Filters) => request<FinanceOverview>(`${BASE}/dashboard${query(filters)}`),
    report: (filters: Filters) => request<FinanceReport>(`${BASE}/report${query(filters)}`),
    options: () => request<InvoiceOptions>(`${BASE}/options`),

    customers: {
      list: () => request<Customer[]>(`${BASE}/customers`),
      get: (id: number) => request<Customer>(`${BASE}/customers/${id}`),
      create: (data: CustomerInput) => request<Customer>(`${BASE}/customers`, send("POST", data)),
      update: (id: number, data: CustomerInput) => request<Customer>(`${BASE}/customers/${id}`, send("PUT", data)),
      remove: (id: number) => request<void>(`${BASE}/customers/${id}`, { method: "DELETE" }),
      uploadLogo: (id: number, file: File) => request<Customer>(`${BASE}/customers/${id}/logo`, logoForm(file)),
      removeLogo: (id: number) => request<void>(`${BASE}/customers/${id}/logo`, { method: "DELETE" }),
    },

    items: {
      list: () => request<FinanceItem[]>(`${BASE}/items`),
      create: (data: FinanceItemInput) => request<FinanceItem>(`${BASE}/items`, send("POST", data)),
      update: (id: number, data: FinanceItemInput) => request<FinanceItem>(`${BASE}/items/${id}`, send("PUT", data)),
      remove: (id: number) => request<void>(`${BASE}/items/${id}`, { method: "DELETE" }),
    },

    invoices: {
      list: (filters: Filters) => request<Paginated<InvoiceRow> & { counts: Record<InvoiceStatus | "overdue" | "all", number> }>(`${BASE}/invoices${query(filters)}`),
      get: (id: number) => request<Invoice>(`${BASE}/invoices/${id}`),
      /** From a printed invoice's QR code. */
      open: (token: string) => request<{ id: number }>(`${BASE}/invoices/open/${encodeURIComponent(token)}`),
      html: (id: number) => request<{ html: string; name: string; receipt: boolean }>(`${BASE}/invoices/${id}/html`),
      /** Totals while typing: never blocks the screen. */
      calculate: (data: InvoiceMoneyInput) => request<InvoiceTotals & { items: InvoiceLineTotals[] }>(`${BASE}/invoices/calculate`, { ...send("POST", data), background: true }),
      create: (data: InvoiceInput) => request<Invoice>(`${BASE}/invoices`, send("POST", data)),
      /** created: false = that number is here already, and nothing changed. */
      import: (data: InvoiceImport) => request<{ created: boolean; id: number | null }>(`${BASE}/invoices/import`, send("POST", data)),
      update: (id: number, data: InvoiceInput) => request<Invoice>(`${BASE}/invoices/${id}`, send("PUT", data)),
      remove: (id: number) => request<void>(`${BASE}/invoices/${id}`, { method: "DELETE" }),
      issue: (id: number) => request<Invoice>(`${BASE}/invoices/${id}/issue`, send("POST")),
      cancel: (id: number, reason: string) => request<Invoice>(`${BASE}/invoices/${id}/cancel`, send("POST", { reason })),
      pay: (id: number, data: PaymentInput) => request<Payment>(`${BASE}/invoices/${id}/payments`, send("POST", data)),
    },

    payments: {
      list: (filters: Filters) => request<Paginated<PaymentRow>>(`${BASE}/payments${query(filters)}`),
      reverse: (id: number, reason: string) => request<Payment>(`${BASE}/payments/${id}/reverse`, send("POST", { reason })),
    },

    settings: {
      get: () => request<FinanceSettings>(`${BASE}/settings`),
      save: (data: FinanceSettingsInput) => request<FinanceSettings>(`${BASE}/settings`, send("PUT", data)),
      saveLook: (data: InvoiceLook) => request<FinanceSettings>(`${BASE}/settings/look`, send("PUT", data)),
      preview: (data: InvoiceLook) => request<{ html: string }>(`${BASE}/settings/preview`, { ...send("POST", data), background: true }),
      uploadLogo: (file: File) => request<FinanceSettings>(`${BASE}/settings/logo`, logoForm(file)),
      removeLogo: () => request<FinanceSettings>(`${BASE}/settings/logo`, { method: "DELETE" }),
    },
  },
};
