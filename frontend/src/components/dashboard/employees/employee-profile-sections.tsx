"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Progress,
  SECTION_LOOK,
  countMissing,
  countedFields,
  formFromEmployee,
  formSections,
  formatSalary,
  hasLeft,
  labelIn,
  type SalaryAccess,
  type SectionKey,
} from "@/components/dashboard/employees/employee-form";
import type { Employee } from "@/lib/api";
import { dateLocale, useLang, useT, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Row = { label: string; value: string | null | undefined; wide?: boolean };

function dateLabel(value: string | null | undefined, lang: Lang): string | null {
  if (!value) return null;
  return new Date(value.slice(0, 10) + "T00:00:00").toLocaleDateString(dateLocale(lang), { year: "numeric", month: "short", day: "numeric" });
}

/**
 * The employee's saved details as read-only cards, one per form section
 * (Name, Contact, Job, …). Each card shows what's still missing; with
 * `onEdit`, the card and its Edit button open the edit modal on that section.
 */
export function EmployeeProfileSections({
  employee,
  salaryAccess,
  hasDepartments,
  onEdit,
  only,
  className,
}: {
  employee: Employee;
  salaryAccess: SalaryAccess;
  hasDepartments: boolean;
  // Leave out for read-only.
  onEdit?: (section: SectionKey) => void;
  // Show just these sections, in this order (one tab of the quick view). Default: all.
  only?: SectionKey[];
  // E.g. "2xl:grid-cols-1" inside a modal, where two columns would be cramped.
  className?: string;
}) {
  const t = useT();
  const lang = useLang();
  const counted = countedFields(formFromEmployee(employee), { hasDepartments, salary: salaryAccess });
  const e = employee;

  const rows: Record<SectionKey, Row[]> = {
    name: [
      { label: t("employees.form.fullName"), value: e.name },
      { label: t("employees.form.nameKm"), value: e.name_km },
      { label: t("employees.form.firstName"), value: e.first_name },
      { label: t("employees.form.lastName"), value: e.last_name },
      { label: t("employees.form.nickname"), value: e.nickname },
    ],
    contact: [
      { label: t("employees.form.phone"), value: e.phone },
      { label: t("employees.form.email"), value: e.email },
    ],
    job: [
      { label: t("employees.form.employeeCode"), value: e.employee_code },
      { label: t("common.field.branch"), value: e.branch?.name },
      ...(hasDepartments ? [{ label: t("employees.form.department"), value: e.department?.name }] : []),
      ...(e.team ? [{ label: t("employees.form.team"), value: e.team.name }] : []),
      { label: t("employees.form.jobTitle"), value: e.job_title },
      { label: t("employees.form.manager"), value: e.manager?.name },
      { label: t("employees.form.employmentType"), value: e.employment_type ? labelIn(lang, "type", e.employment_type) : null },
      { label: t("employees.form.hireDate"), value: dateLabel(e.hire_date, lang) },
      { label: t("common.field.status"), value: labelIn(lang, "status", e.employment_status) },
      ...(e.employment_status === "probation" ? [{ label: t("employees.probation.endDate"), value: dateLabel(e.probation_end_date, lang) }] : []),
      ...(hasLeft(e.employment_status) ? [{ label: t("employees.form.lastDay"), value: dateLabel(e.termination_date, lang) }] : []),
    ],
    personal: [
      { label: t("employees.form.gender"), value: e.gender ? labelIn(lang, "gender", e.gender) : null },
      { label: t("employees.form.dateOfBirth"), value: dateLabel(e.date_of_birth, lang) },
      { label: t("employees.form.nationality"), value: e.nationality },
      { label: t("employees.form.address"), value: e.address, wide: true },
    ],
    documents: [
      { label: t("employees.form.nationalId"), value: e.national_id_number },
      { label: t("employees.form.passport"), value: e.passport_number },
      { label: t("employees.form.nssf"), value: e.nssf_number },
      { label: t("employees.form.taxId"), value: e.tax_id },
    ],
    pay: [
      { label: t("employees.form.baseSalary"), value: e.base_salary ? formatSalary(e.base_salary, e.salary_currency) : null },
      { label: t("employees.form.bank"), value: e.bank_name },
      { label: t("employees.form.bankAccount"), value: e.bank_account_number },
    ],
    other: [
      { label: t("common.field.notes"), value: e.notes, wide: true },
      { label: t("common.order.label"), value: e.sort_order != null ? String(e.sort_order) : null },
    ],
  };

  return (
    <div className={cn("grid grid-cols-1 gap-4 2xl:grid-cols-2", className)}>
      {(only ?? formSections(salaryAccess)).map((key) => {
        const look = SECTION_LOOK[key];
        const missing = countMissing(counted[key]);
        const title = t(`employees.form.section.${key}.title`);

        return (
          <Card key={key} className="gap-0 overflow-hidden py-0 max-sm:rounded-2xl">
            {/* Header: tinted icon, title, what's missing, Edit. */}
            <div className="flex items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg ring-1", look.tile)}>
                <look.icon className="size-4" />
              </span>
              <h3 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h3>
              <Progress missing={missing} total={counted[key].length} />
              {onEdit && (
                <Button variant="ghost" size="sm" onClick={() => onEdit(key)} aria-label={`${t("common.action.edit")} ${title}`}>
                  <Pencil className="size-3.5" />
                  <span className="max-sm:sr-only">{t("common.action.edit")}</span>
                </Button>
              )}
            </div>

            {/* The values. The whole block opens the editor too — an easy target on a phone. */}
            <button
              type="button"
              disabled={!onEdit}
              onClick={() => onEdit?.(key)}
              tabIndex={-1}
              className={cn(
                "grid w-full grid-cols-1 gap-x-6 border-t px-4 text-left sm:grid-cols-2 sm:px-5 sm:py-1.5",
                onEdit && "cursor-pointer transition-colors hover:bg-muted/40 active:bg-muted/60",
              )}
            >
              {rows[key].map((row) => (
                <span key={row.label} className={cn("flex items-center justify-between gap-3 border-b border-border/60 py-3 last:border-b-0 sm:flex-col sm:items-start sm:justify-start sm:gap-0.5 sm:border-b-0", row.wide && "sm:col-span-2")}>
                  <span className="shrink-0 text-sm text-muted-foreground sm:text-xs">{row.label}</span>
                  <span
                    className={cn(
                      "min-w-0 text-right text-sm font-medium wrap-break-word sm:text-left",
                      !row.value && "font-normal text-muted-foreground/70",
                    )}
                  >
                    {row.value || t("employees.editDialog.notSet")}
                  </span>
                </span>
              ))}
            </button>
          </Card>
        );
      })}
    </div>
  );
}
