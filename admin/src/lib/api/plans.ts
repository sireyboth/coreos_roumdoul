import { request } from "./client";

export const PLAN_STATUSES = ["active", "inactive"] as const;
export const PLAN_INTERVALS = ["monthly", "yearly"] as const;
export type PlanInterval = (typeof PLAN_INTERVALS)[number];

export type PlanPrice = { id: number; interval: PlanInterval; amount: string; currency: string };

export type Plan = {
  id: number;
  name: string;
  code: string;
  description: string | null;
  max_employees: number | null;
  max_branches: number | null;
  status: (typeof PLAN_STATUSES)[number];
  modules: string[];
  prices: PlanPrice[];
  companies_count: number;
};

export type PlanModule = { code: string; name: string; status: string };

/** What is sent to create or change a plan. A null limit means unlimited. */
export type PlanInput = Pick<Plan, "name" | "code" | "description" | "max_employees" | "max_branches" | "status" | "modules"> & {
  prices: Omit<PlanPrice, "id">[];
};

export const plansApi = {
  list: () => request<{ data: Plan[]; modules: PlanModule[] }>("/plans"),
  save: (id: number | null, input: PlanInput) =>
    request<Plan>(id === null ? "/plans" : `/plans/${id}`, { method: id === null ? "POST" : "PUT", body: JSON.stringify(input) }),
};
