import { request, type Paginated } from "./client";
import type { SubscriptionCompany } from "./subscriptions";

export const INVOICE_STATUSES = ["open", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Dates are "YYYY-MM-DD". Amounts are text, to the cent. */
export type Invoice = {
  id: number;
  number: string;
  company: SubscriptionCompany | null;
  amount: string;
  currency: string;
  period_start: string | null;
  period_end: string | null;
  due_on: string;
  status: InvoiceStatus;
  overdue: boolean;
  paid_on: string | null;
  payment_method: string | null;
  void_reason: string | null;
  note: string | null;
};

export type InvoiceInput = {
  company_id: number;
  amount: string;
  due_on: string;
  period_start: string | null;
  period_end: string | null;
  note: string | null;
};

export type InvoiceList = { invoices: Paginated<Invoice>; totals: { open: string; overdue: string; currency: string } };

export const billingApi = {
  list: ({ search, status, page }: { search: string; status: InvoiceStatus | ""; page: number }) => {
    const query = new URLSearchParams({ page: String(page) });
    if (search) query.set("search", search);
    if (status) query.set("status", status);
    return request<InvoiceList>(`/billing/invoices?${query}`);
  },
  findCompanies: (search: string) => request<SubscriptionCompany[]>(`/billing/companies?${new URLSearchParams({ search })}`),
  issue: (input: InvoiceInput) => request<null>("/billing/invoices", { method: "POST", body: JSON.stringify(input) }),
  pay: (id: number, input: { paid_on: string; payment_method: string | null }) =>
    request<void>(`/billing/invoices/${id}/pay`, { method: "POST", body: JSON.stringify(input) }),
  void: (id: number, reason: string) => request<void>(`/billing/invoices/${id}/void`, { method: "POST", body: JSON.stringify({ reason }) }),
};
