"use client";

import { useCallback } from "react";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { MemberSection } from "./member-section";
import { RoleSection } from "./role-section";

export function TeamPage() {
  const t = useT();
  const load = useCallback(() => api.team.get(), []);
  const { data, error, setData } = useLoad(load);

  return (
    <div className="max-w-4xl space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t("team.title")}</h1>
      {!data ? (
        <LoadState error={error} />
      ) : (
        <>
          <MemberSection team={data} onSaved={setData} />
          <RoleSection team={data} onSaved={setData} />
        </>
      )}
    </div>
  );
}
