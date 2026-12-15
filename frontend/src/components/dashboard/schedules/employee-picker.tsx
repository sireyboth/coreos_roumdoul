"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Employee } from "@/lib/api";
import { useT } from "@/lib/i18n";

/**
 * A searchable checklist of employees with "select everyone (shown)". Used by
 * the bulk dialogs (roster days, days off). The caller decides who is listed,
 * e.g. only people still employed.
 */
export function EmployeePicker({
  employees,
  picked,
  onChange,
}: {
  employees: Employee[];
  picked: Set<number>;
  onChange: (picked: Set<number>) => void;
}) {
  const t = useT();
  const [search, setSearch] = useState("");

  const term = search.trim().toLowerCase();
  const shown = employees.filter((e) => !term || [e.name, e.employee_code, e.job_title].some((v) => v?.toLowerCase().includes(term)));
  const allShownPicked = shown.length > 0 && shown.every((e) => picked.has(e.id));

  function toggle(id: number) {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  }

  function toggleAllShown() {
    const next = new Set(picked);
    for (const e of shown) {
      if (allShownPicked) next.delete(e.id);
      else next.add(e.id);
    }
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>{t("schedules.bulk.employees")}</Label>
        <span className="text-xs text-muted-foreground">{t("common.table.selected", { n: picked.size })}</span>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("common.table.search")}
          aria-label={t("schedules.bulk.searchEmployees")}
          className="pl-8"
        />
      </div>
      <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
        <label className="flex cursor-pointer items-center gap-2.5 border-b border-border bg-muted/50 px-3 py-2 text-sm font-medium">
          <input type="checkbox" checked={allShownPicked} onChange={toggleAllShown} className="size-4 rounded border-input" />
          {term ? t("schedules.bulk.selectShown") : t("schedules.bulk.selectAll")}
        </label>
        {shown.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{t("schedules.bulk.noMatch")}</p>}
        <ul className="divide-y divide-border">
          {shown.map((employee) => (
            <li key={employee.id}>
              <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-muted/50">
                <input
                  type="checkbox"
                  checked={picked.has(employee.id)}
                  onChange={() => toggle(employee.id)}
                  className="size-4 rounded border-input"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{employee.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[employee.job_title, employee.department?.name, employee.branch?.name].filter(Boolean).join(" · ") || "—"}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
