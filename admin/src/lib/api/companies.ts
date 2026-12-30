import { request, type Paginated } from "./client";
import type { SubscriptionStatus } from "./subscriptions";

export const COMPANY_STATUSES = ["trial", "active", "suspended", "cancelled"] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export type CompanySummary = {
  id: number;
  name: string;
  company_code: string | null;
  status: CompanyStatus;
  trial_expired: boolean;
  trial_ends_at: string | null;
  plan: string | null;
  employees_count: number;
  branches_count: number;
  created_at: string | null;
};

export type CompanyDetail = CompanySummary & {
  email: string | null;
  phone: string | null;
  industry: string | null;
  timezone: string;
  default_currency: string;
  subscription_status: SubscriptionStatus | null;
  max_employees: number | null;
  max_branches: number | null;
  modules: Record<string, boolean>;
};

export const companiesApi = {
  list: ({ search, status, page }: { search: string; status: CompanyStatus | ""; page: number }) => {
    const query = new URLSearchParams({ page: String(page) });
    if (search) query.set("search", search);
    if (status) query.set("status", status);
    return request<Paginated<CompanySummary>>(`/companies?${query}`);
  },
  get: (id: number) => request<CompanyDetail>(`/companies/${id}`),
};
