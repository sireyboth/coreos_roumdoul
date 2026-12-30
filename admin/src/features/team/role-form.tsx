"use client";

import { useState } from "react";
import { CheckboxList } from "@/components/shared/checkbox-list";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type Team, type TeamRole } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { permissionLabel } from "./permission-label";

export function RoleForm({
  role,
  grantable,
  onSaved,
  onCancel,
}: {
  role: TeamRole | null;
  grantable: string[];
  onSaved: (team: Team) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState(role?.permissions ?? []);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onSaved(await api.team.saveRole(role?.id ?? null, { name, description: description || null, permissions }));
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border-2 border-primary/40 bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="role-name">{t("team.name")}</Label>
          <Input id="role-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="role-description">{t("team.description")}</Label>
          <Input id="role-description" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>
      <CheckboxList
        legend={t("team.permissions")}
        chosen={permissions}
        onChange={setPermissions}
        options={grantable.map((code) => ({ value: code, label: permissionLabel(t, code) }))}
      />
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? t("common.saving") : t("common.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
