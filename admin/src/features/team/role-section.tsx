"use client";

import { useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { Button } from "@/components/ui/button";
import type { Team, TeamRole } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { permissionLabel } from "./permission-label";
import { RoleForm } from "./role-form";

export function RoleSection({ team, onSaved }: { team: Team; onSaved: (team: Team) => void }) {
  const t = useT();
  const canManage = useCan(PERMISSIONS.teamManage);
  // undefined = closed, null = a new role.
  const [editing, setEditing] = useState<TeamRole | null | undefined>(undefined);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("team.roles")}</h2>
        {canManage && <Button onClick={() => setEditing(null)}>{t("team.addRole")}</Button>}
      </div>

      {editing !== undefined && (
        <RoleForm
          key={editing?.id ?? "new"}
          role={editing}
          grantable={team.grantable}
          onSaved={(saved) => {
            onSaved(saved);
            setEditing(undefined);
          }}
          onCancel={() => setEditing(undefined)}
        />
      )}

      <ul className="space-y-2">
        {team.roles.map((role) => (
          <li key={role.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{role.name}</p>
                {role.description && <p className="text-sm text-muted-foreground">{role.description}</p>}
              </div>
              {canManage && role.can_edit && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(role)}>
                  {t("common.edit")}
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {role.permissions.includes("*") ? t("team.everything") : role.permissions.map((code) => permissionLabel(t, code)).join(" · ") || "—"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
