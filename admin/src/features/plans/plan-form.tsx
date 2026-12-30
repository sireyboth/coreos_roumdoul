"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { CheckboxList } from "@/components/shared/checkbox-list";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { api, ApiError, PLAN_INTERVALS, PLAN_STATUSES, type Plan, type PlanModule } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";

const limit = (value: string) => (value.trim() === "" ? null : Number(value));

export function PlanForm({ plan, modules }: { plan: Plan | null; modules: PlanModule[] }) {
  const t = useT();
  const router = useRouter();
  const canManage = useCan(PERMISSIONS.plansManage);
  const [name, setName] = useState(plan?.name ?? "");
  const [code, setCode] = useState(plan?.code ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [status, setStatus] = useState(plan?.status ?? "active");
  const [employees, setEmployees] = useState(plan?.max_employees?.toString() ?? "");
  const [branches, setBranches] = useState(plan?.max_branches?.toString() ?? "");
  const [chosen, setChosen] = useState(plan?.modules ?? []);
  const [prices, setPrices] = useState(() =>
    PLAN_INTERVALS.map((interval) => {
      const price = plan?.prices.find((item) => item.interval === interval);
      return { interval, amount: price?.amount ?? "", currency: price?.currency ?? "USD" };
    }),
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  const setPrice = (index: number, change: { amount?: string; currency?: string }) =>
    setPrices(prices.map((price, i) => (i === index ? { ...price, ...change } : price)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.plans.save(plan?.id ?? null, {
        name,
        code,
        description: description || null,
        status,
        max_employees: limit(employees),
        max_branches: limit(branches),
        modules: chosen,
        prices: prices.filter((price) => price.amount.trim() !== ""),
      });
      router.push("/plans");
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {plan && plan.companies_count > 0 && (
        <p className="rounded-lg bg-warning/15 px-3 py-2 text-sm font-medium text-warning">{t("plans.inUse", { count: plan.companies_count })}</p>
      )}

      <fieldset disabled={!canManage} className="space-y-5 rounded-xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">{t("plans.name")}</Label>
            <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="code">{t("plans.code")}</Label>
            <Input id="code" required value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="description">{t("plans.description")}</Label>
            <Input id="description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="employees">{t("plans.maxEmployees")}</Label>
            <Input id="employees" type="number" min={0} value={employees} onChange={(e) => setEmployees(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="branches">{t("plans.maxBranches")}</Label>
            <Input id="branches" type="number" min={0} value={branches} onChange={(e) => setBranches(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">{t("plans.unlimitedHint")}</p>
          <div className="space-y-2">
            <Label htmlFor="status">{t("plans.status")}</Label>
            <Select id="status" className="w-full" value={status} onChange={(e) => setStatus(e.target.value as Plan["status"])}>
              {PLAN_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`plans.${value}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <CheckboxList
          legend={t("plans.modules")}
          chosen={chosen}
          onChange={setChosen}
          options={modules.map((module) => ({
            value: module.code,
            label: module.name,
            note: module.status === "active" ? undefined : t("plans.inactiveModule"),
          }))}
        />

        <div>
          <p className="text-sm font-medium">{t("plans.prices")}</p>
          <p className="text-xs text-muted-foreground">{t("plans.priceHint")}</p>
          {prices.map((price, index) => (
            <div key={price.interval} className="mt-2 flex items-center gap-2">
              <span className="w-24 text-sm">{t(`plans.${price.interval}`)}</span>
              <Input
                className="w-32"
                inputMode="decimal"
                aria-label={t(`plans.${price.interval}`)}
                value={price.amount}
                onChange={(e) => setPrice(index, { amount: e.target.value })}
              />
              <Input
                className="w-20 uppercase"
                maxLength={3}
                aria-label={t("plans.currency")}
                value={price.currency}
                onChange={(e) => setPrice(index, { currency: e.target.value.toUpperCase() })}
              />
            </div>
          ))}
        </div>
      </fieldset>

      <FormError error={error} />
      {canManage && (
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? t("common.saving") : t("common.save")}
        </Button>
      )}
    </form>
  );
}
