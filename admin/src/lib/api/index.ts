// Everyone imports from "@/lib/api". A new area = a new file + its lines here.
import { auditLogsApi } from "./audit-logs";
import { authApi } from "./auth";
import { billingApi } from "./billing";
import { companiesApi } from "./companies";
import { dashboardApi } from "./dashboard";
import { exchangeRatesApi } from "./exchange-rates";
import { modulesApi } from "./modules";
import { plansApi } from "./plans";
import { subscriptionsApi } from "./subscriptions";
import { taxRatesApi } from "./tax-rates";
import { teamApi } from "./team";

export const api = {
  auth: authApi,
  companies: companiesApi,
  plans: plansApi,
  subscriptions: subscriptionsApi,
  auditLogs: auditLogsApi,
  taxRates: taxRatesApi,
  exchangeRates: exchangeRatesApi,
  team: teamApi,
  dashboard: dashboardApi,
  modules: modulesApi,
  billing: billingApi,
};

export { ApiError, clearToken, getToken, setToken, SIGNED_OUT_EVENT, type Paginated } from "./client";
export type { Admin } from "./auth";
export { COMPANY_STATUSES, type CompanyDetail, type CompanyStatus, type CompanySummary } from "./companies";
export { PLAN_INTERVALS, PLAN_STATUSES, type Plan, type PlanInput, type PlanInterval, type PlanModule } from "./plans";
export {
  SUBSCRIPTION_STATUSES,
  type CompanySubscription,
  type Subscription,
  type SubscriptionCompany,
  type SubscriptionStatus,
} from "./subscriptions";
export type { AuditLog, AuditLogDetail } from "./audit-logs";
export type { ExchangeRate } from "./exchange-rates";
export { TAX_RATE_KINDS, type NssfParams, type TaxOnSalaryParams, type TaxRate, type TaxRateInput, type TaxRateKind } from "./tax-rates";
export type { Team, TeamMember, TeamRole } from "./team";
export { INVOICE_STATUSES, type Invoice, type InvoiceStatus } from "./billing";
export type { BillingOverview, CompaniesOverview, Finding, FindingItem, FindingKey, Overview, SubscriptionsOverview } from "./dashboard";
export type { Module } from "./modules";
