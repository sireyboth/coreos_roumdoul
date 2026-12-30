"use client";

import { useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { api, ApiError, SUBSCRIPTION_STATUSES, type CompanySubscription, type SubscriptionStatus } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";

export function SubscriptionForm({ view, onSaved }: { view: CompanySubscription; onSaved: (view: CompanySubscription) => void }) {
  const t = useT();
  const canManage = useCan(PERMISSIONS.subscriptionsManage);
  const { current } = view;
  const [planId, setPlanId] = useState(current?.plan_id.toString() ?? "");
  const [priceId, setPriceId] = useState(current?.plan_price_id?.toString() ?? "");
  const [status, setStatus] = useState<SubscriptionStatus>(current?.status ?? "trialing");
  const [starts, setStarts] = useState(current?.starts_on ?? "");
  const [ends, setEnds] = useState(current?.ends_on ?? "");
  const [trialEnds, setTrialEnds] = useState(current?.trial_ends_on ?? "");
  const [error, setError] = useState<ApiError | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  // A retired plan stays listed only for the company already on it.
  const plans = view.plans.filter((plan) => plan.status === "active" || plan.id === current?.plan_id);
  const prices = plans.find((plan) => plan.id === Number(planId))?.prices ?? [];
  const dates = [
    { id: "starts", label: t("subscriptions.starts"), value: starts, set: setStarts },
    { id: "ends", label: t("subscriptions.ends"), value: ends, set: setEnds },
    { id: "trial", label: t("subscriptions.trialEnds"), value: trialEnds, set: setTrialEnds },
  ];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setState("saving");
    try {
      onSaved(
        await api.subscriptions.save(view.company.id, {
          plan_id: Number(planId),
          plan_price_id: priceId ? Number(priceId) : null,
          status,
          starts_on: starts || null,
          ends_on: ends || null,
          trial_ends_on: trialEnds || null,
        }),
      );
      setState("saved");
    } catch (err) {
      setError(err as ApiError);
      setState("idle");
    }
  }

  return (
    <form onSubmit={submit} onChange={() => setState("idle")} className="max-w-3xl space-y-4">
      <fieldset disabled={!canManage} className="space-y-4 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">{t("subscriptions.current")}</h2>
        {!current && <p className="text-sm text-muted-foreground">{t("subscriptions.none")}</p>}
        {current?.status === "cancelled" && <p className="text-sm text-muted-foreground">{t("subscriptions.restart")}</p>}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="plan">{t("subscriptions.plan")}</Label>
            <Select
              id="plan"
              className="w-full"
              required
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                setPriceId("");
              }}
            >
              <option value="">—</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="price">{t("subscriptions.billing")}</Label>
            <Select id="price" className="w-full" value={priceId} onChange={(e) => setPriceId(e.target.value)}>
              <option value="">{t("subscriptions.noPrice")}</option>
              {prices.map((price) => (
                <option key={price.id} value={price.id}>
                  {t(`plans.${price.interval}`)} · {price.amount} {price.currency}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">{t("subscriptions.status")}</Label>
            <Select id="status" className="w-full" value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}>
              {SUBSCRIPTION_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`subscriptions.${value}`)}
                </option>
              ))}
            </Select>
          </div>
          {dates.map((date) => (
            <div key={date.id} className="space-y-2">
              <Label htmlFor={date.id}>{date.label}</Label>
              <Input id={date.id} type="date" value={date.value} onChange={(e) => date.set(e.target.value)} />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t("subscriptions.accessHint")}</p>
      </fieldset>

      <FormError error={error} />
      {canManage && (
        <div className="flex items-center gap-3">
          <Button type="submit" size="lg" disabled={state === "saving"}>
            {state === "saving" ? t("common.saving") : current ? t("common.save") : t("subscriptions.start")}
          </Button>
          {state === "saved" && (
            <span role="status" className="text-sm text-success">
              {t("common.saved")}
            </span>
          )}
        </div>
      )}
    </form>
  );
}
