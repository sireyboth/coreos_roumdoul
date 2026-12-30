import { request, type Paginated } from "./client";
import type { Plan, PlanInterval } from "./plans";

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export type SubscriptionCompany = { id: number; name: string; company_code: string | null };

/** Dates are "YYYY-MM-DD" in the company's own time zone. */
export type Subscription = {
  id: number;
  company: SubscriptionCompany;
  plan_id: number;
  plan: string | null;
  plan_price_id: number | null;
  interval: PlanInterval | null;
  status: SubscriptionStatus;
  starts_on: string | null;
  ends_on: string | null;
  trial_ends_on: string | null;
  cancelled_on: string | null;
};

export type SubscriptionInput = Pick<Subscription, "plan_id" | "plan_price_id" | "status" | "starts_on" | "ends_on" | "trial_ends_on">;

export type CompanySubscription = {
  company: SubscriptionCompany;
  current: Subscription | null;
  history: Subscription[];
  plans: Plan[];
};

export const subscriptionsApi = {
  list: ({ search, status, page }: { search: string; status: SubscriptionStatus | ""; page: number }) => {
    const query = new URLSearchParams({ page: String(page) });
    if (search) query.set("search", search);
    if (status) query.set("status", status);
    return request<Paginated<Subscription>>(`/subscriptions?${query}`);
  },
  findCompanies: (search: string) => request<SubscriptionCompany[]>(`/subscriptions/companies?${new URLSearchParams({ search })}`),
  forCompany: (companyId: number) => request<CompanySubscription>(`/subscriptions/companies/${companyId}`),
  save: (companyId: number, input: SubscriptionInput) =>
    request<CompanySubscription>(`/subscriptions/companies/${companyId}`, { method: "PUT", body: JSON.stringify(input) }),
};
