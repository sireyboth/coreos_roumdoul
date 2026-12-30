import { request } from "./client";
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

export const dashboardApi = {
  findings: () => request<{ data: Finding[] }>("/dashboard"),
};
