"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { can, PERMISSIONS } from "@/lib/permissions";
import type { Admin } from "@/lib/api";
import { CompanySearch } from "./company-search";
import { LanguageSwitch } from "./language-switch";

export function Header({ admin, onSignOut }: { admin: Admin; onSignOut: () => void }) {
  const t = useT();
  return (
    <header className="flex items-center justify-end gap-2 border-b border-border bg-card px-4 py-2.5 sm:px-6">
      <div className="mr-auto flex min-w-0 flex-1 items-center">{can(admin, PERMISSIONS.companiesView) && <CompanySearch />}</div>
      <div className="min-w-0 text-right leading-tight">
        <p className="truncate text-sm font-medium">{admin.name}</p>
        <p className="truncate text-xs text-muted-foreground">{admin.email}</p>
      </div>
      <LanguageSwitch />
      <Button variant="outline" size="sm" onClick={onSignOut}>
        <LogOut />
        {t("common.signOut")}
      </Button>
    </header>
  );
}
