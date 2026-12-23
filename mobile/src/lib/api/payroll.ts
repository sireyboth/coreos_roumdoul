// Your own pay: today's salary and the payslips of approved or paid pay runs. Same endpoint and
// shapes as the web app's frontend/src/lib/api/payroll.ts, trimmed to what the app reads.

import { request } from './client';

/** Money arrives as a decimal string ("420.00") or a number: only format it, never add it up here. */
type Amount = string | number;

export type MyPayslipRow = {
  id: number;
  currency: string;
  gross: Amount;
  nssf_employee: Amount;
  tax: Amount;
  net: Amount;
  period_start: string; // "2026-11-01"
  period_end: string;
  status: string; // "approved" or "paid"
  paid_at: string | null;
};

export type MyPay = {
  /** The salary in force today; null when none is set. */
  salary: { amount: Amount; currency: string; pay_type: 'monthly' | 'daily'; effective_from: string } | null;
  /** Newest first. */
  payslips: MyPayslipRow[];
};

export const payrollApi = {
  myPay: {
    get: () => request<MyPay>('/profile/pay'),
  },
};
