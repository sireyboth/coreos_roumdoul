import { request } from "./client";

export const TAX_RATE_KINDS = ["tax_on_salary", "nssf"] as const;
export type TaxRateKind = (typeof TAX_RATE_KINDS)[number];

/** Amounts in riel; shares as decimals (0.02 = 2%). up_to null = everything above. */
export type TaxOnSalaryParams = {
  brackets: { up_to: number | null; rate: number }[];
  dependent_allowance: number;
  non_resident_rate: number;
  deduct_employee_nssf: boolean;
};

export type NssfParams = {
  wage_floor: number;
  wage_ceiling: number;
  employee: Record<string, number>;
  employer: Record<string, number>;
};

export type TaxRateInput = { effective_from: string; note: string | null } & (
  | { kind: "tax_on_salary"; params: TaxOnSalaryParams }
  | { kind: "nssf"; params: NssfParams }
);

export type TaxRate = TaxRateInput & { id: number; in_force: boolean; editable: boolean };

export const taxRatesApi = {
  list: () => request<{ data: TaxRate[] }>("/tax-rates"),
  save: (id: number | null, input: TaxRateInput) =>
    request<{ data: TaxRate[] }>(id === null ? "/tax-rates" : `/tax-rates/${id}`, {
      method: id === null ? "POST" : "PUT",
      body: JSON.stringify(input),
    }),
};
