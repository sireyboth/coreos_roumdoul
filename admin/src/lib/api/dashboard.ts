import { request } from "./client";
import type { AuditLog } from "./audit-logs";
import type { CompanyStatus } from "./companies";
import type { SubscriptionCompany } from "./subscriptions";

export type FindingKey = "trials_ending" | "expired_active" | "no_plan" | "plan_limit" | "overdue_invoices" | "exchange_rate";

/** Which facts are filled depends on the finding. */
export type FindingItem = {
  company: SubscriptionCompany | null;
  date?: string;
  month?: string;
  number?: string;
  amount?: string;
  resource?: "employees" | "branches";
  used?: number;
  limit?: number;
};

export type Finding = { key: FindingKey; total: number; items: FindingItem[] };

export type AgingBucket = "not_due" | "days_1_30" | "days_31_60" | "days_over_60";

export type CompaniesOverview = {
  total: number;
  new_this_month: number;
  by_status: { status: CompanyStatus; count: number }[];
  growth: { month: string; new: number; total: number }[];
  largest: { id: number; name: string; plan: string | null; employees: number; max_employees: number | null }[];
};

export type SubscriptionsOverview = {
  mrr: string;
  running: number;
  currency: string;
  plans: { plan: string | null; companies: number; mrr: string }[];
};

export type BillingOverview = {
  open: string;
  overdue: string;
  currency: string;
  collected_this_month: string;
  collected_last_month: string;
  months: { month: string; issued: string; collected: string }[];
  aging: { bucket: AgingBucket; count: number; amount: string }[];
};

/** Months are "YYYY-MM", the last 12, oldest first. A section is null without its permission. */
export type Overview = {
  companies: CompaniesOverview | null;
  subscriptions: SubscriptionsOverview | null;
  billing: BillingOverview | null;
  activity: AuditLog[] | null;
};

export const dashboardApi = {
  overview: () => request<Overview>("/dashboard/overview"),
  findings: () => request<{ data: Finding[] }>("/dashboard"),
};
