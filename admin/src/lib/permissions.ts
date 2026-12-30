// The only place for permission codes and can(). The codes are the ones in
// backend/app/Support/PlatformPermissions.php. This decides what is shown; the
// API checks every request again.
import type { Admin } from "@/lib/api";

export const PERMISSIONS = {
  companiesView: "companies.view",
  plansView: "plans.view",
  plansManage: "plans.manage",
  subscriptionsView: "subscriptions.view",
  subscriptionsManage: "subscriptions.manage",
  auditLogsView: "audit_logs.view",
  taxRatesView: "statutory_rates.view",
  taxRatesManage: "statutory_rates.manage",
  exchangeRatesView: "tax_exchange_rates.view",
  exchangeRatesManage: "tax_exchange_rates.manage",
  teamView: "team.view",
  teamManage: "team.manage",
  modulesView: "modules.view",
  modulesManage: "modules.manage",
  billingView: "billing.view",
  billingManage: "billing.manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** "*" is a super-admin. */
export const can = (admin: Admin, permission: Permission) =>
  admin.permissions.includes("*") || admin.permissions.includes(permission);
