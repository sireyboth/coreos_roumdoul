"use client";

import Link from "next/link";
import { useCallback } from "react";
import { ArrowLeft } from "lucide-react";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PlanForm } from "./plan-form";

/** id null = a new plan. */
export function PlanEditor({ id }: { id: number | null }) {
  const t = useT();
  const load = useCallback(() => api.plans.list(), []);
  const { data, error } = useLoad(load);
  const plan = data?.data.find((item) => item.id === id) ?? null;
  const missing = data && id !== null && !plan;

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/plans" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
        <ArrowLeft className="size-4" />
        {t("plans.back")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{id === null ? t("plans.new") : t("plans.edit")}</h1>

      {!data || missing ? (
        <LoadState error={missing ? new ApiError(404, t("common.failed")) : error} />
      ) : (
        <PlanForm plan={plan} modules={data.modules} />
      )}
    </div>
  );
}
