"use client";

import { useState } from "react";
import { Building2, Hash, Palette } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { CompanySettings, LookSettings, NumberSettings } from "@/components/dashboard/finance/settings-forms";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { PillTabs } from "@/components/dashboard/shared/pill-tabs";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type FinanceSettings } from "@/lib/api";
import { useT } from "@/lib/i18n";

type Tab = "look" | "company" | "numbers";

export default function FinanceSettingsPage() {
  const t = useT();
  const { me } = useMe();
  const can = (permission: string) => me?.permissions.includes(permission) ?? false;
  const { data, error } = useApi(() => api.finance.settings.get(), []);
  const [saved, setSaved] = useState<FinanceSettings | null>(null);
  const [tab, setTab] = useState<Tab>("look");
  const settings = saved ?? data;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader title={t("finance.settings.title")} description={t("finance.settings.description")} />
        <PillTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "look", label: t("finance.settings.tabLook"), icon: Palette },
            { id: "company", label: t("finance.settings.tabCompany"), icon: Building2 },
            { id: "numbers", label: t("finance.settings.tabNumbers"), icon: Hash },
          ]}
        />
        {error && <Alert variant="destructive">{error}</Alert>}
        {!settings && !error && <Skeleton className="h-96 w-full rounded-xl" />}
        {settings && tab === "look" && <LookSettings settings={settings} canEdit={can("finance_settings.templates")} onSaved={setSaved} />}
        {settings && tab === "company" && <CompanySettings settings={settings} canEdit={can("finance_settings.manage")} onSaved={setSaved} />}
        {settings && tab === "numbers" && <NumberSettings settings={settings} canEdit={can("finance_settings.manage")} onSaved={setSaved} />}
      </div>
    </div>
  );
}
