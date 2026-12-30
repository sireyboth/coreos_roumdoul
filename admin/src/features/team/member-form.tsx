"use client";

import { useState } from "react";
import { CheckboxList } from "@/components/shared/checkbox-list";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { api, ApiError, type Team, type TeamMember, type TeamRole } from "@/lib/api";
import { useT } from "@/lib/i18n";

export function MemberForm({
  member,
  roles,
  onSaved,
  onCancel,
}: {
  member: TeamMember | null;
  roles: TeamRole[];
  onSaved: (team: Team) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const self = member?.is_you ?? false;
  const [name, setName] = useState(member?.name ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [status, setStatus] = useState(member?.status ?? "active");
  const [roleIds, setRoleIds] = useState(member?.role_ids ?? []);
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onSaved(
        await api.team.saveMember(member?.id ?? null, {
          name,
          email,
          status,
          role_ids: roleIds,
          password: password || undefined,
          current_password: currentPassword || undefined,
        }),
      );
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} autoComplete="off" className="space-y-4 rounded-xl border-2 border-primary/40 bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="member-name">{t("team.name")}</Label>
          <Input id="member-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="member-email">{t("team.email")}</Label>
          <Input id="member-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="member-password">{member ? t("team.passwordNew") : t("team.password")}</Label>
          <Input id="member-password" type="password" autoComplete="new-password" minLength={12} required={!member} value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("team.passwordHint")}</p>
        </div>
        {self && password && (
          <div className="space-y-2">
            <Label htmlFor="member-current">{t("team.currentPassword")}</Label>
            <Input id="member-current" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="member-status">{t("team.status")}</Label>
          <Select id="member-status" className="w-full" disabled={self} value={status} onChange={(e) => setStatus(e.target.value as TeamMember["status"])}>
            <option value="active">{t("team.active")}</option>
            <option value="disabled">{t("team.disabled")}</option>
          </Select>
        </div>
      </div>
      <CheckboxList
        legend={t("team.roles")}
        chosen={roleIds}
        onChange={setRoleIds}
        options={roles.map((role) => ({
          value: role.id,
          label: role.name,
          disabled: self || (!role.can_assign && !member?.role_ids.includes(role.id)),
        }))}
      />
      {self && <p className="text-xs text-muted-foreground">{t("team.selfHint")}</p>}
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
