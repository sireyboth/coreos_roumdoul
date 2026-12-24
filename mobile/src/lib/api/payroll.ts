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
  pay_group?: { id: number; name: string } | null;
};

/** employer: paid by the company on top of your pay (its NSSF share), never taken from it. */
export type PayLineKind = 'earning' | 'deduction' | 'statutory' | 'net_deduction' | 'employer';

/** One day a deduction came from. amount: missing when several times are charged together, 0 when free. */
export type DeductionDay = {
  date: string;
  reason: 'late' | 'early_leave' | 'absent' | 'missing_scan' | 'unpaid_leave' | 'unpaid_permission';
  minutes?: number;
  days?: number;
  amount?: number;
};

export type MyPayslipLine = {
  id: number;
  code: string;
  name: string;
  kind: PayLineKind;
  amount: Amount;
  /** How it was worked out; null when the company hides the details. */
  explanation: string | null;
  /** HR set this amount by hand. */
  adjusted: boolean;
  occurrences: DeductionDay[] | null;
  /** The company forgave part or all of this deduction. */
  waiver: { original_amount: number; waived_amount: number; message: string | null } | null;
};

export type MyPayslip = MyPayslipRow & {
  employee: { id: number; name: string; employee_code: string | null } | null;
  lines: MyPayslipLine[];
  /** The company shows amounts only: no explanations or days. */
  details_hidden: boolean;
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
    /** One of your own payslips, from an approved or paid pay run. */
    payslip: (id: number) => request<MyPayslip>(`/profile/payslips/${id}`),
  },
};
