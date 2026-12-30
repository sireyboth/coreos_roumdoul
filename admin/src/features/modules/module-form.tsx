"use client";

import { useState } from "react";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { api, ApiError, type Module } from "@/lib/api";
import { useT } from "@/lib/i18n";

export function ModuleForm({
  editing,
  onSaved,
  onCancel,
}: {
  editing: Module | null;
  onSaved: (saved: { data: Module[] }) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(editing?.name ?? "");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [status, setStatus] = useState<Module["status"]>(editing?.status ?? "active");
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (editing?.status === "active" && status === "inactive" && !window.confirm(t("modules.confirmInactive", { name: editing.name }))) return;
    setError(null);
    setSaving(true);
    try {
      onSaved(await api.modules.save(editing?.id ?? null, { name, description: description || null, status, ...(editing ? {} : { code }) }));
    } catch (err) {
      setError(err as ApiError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">{editing ? editing.name : t("modules.add")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="module-name">{t("modules.name")}</Label>
          <Input id="module-name" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {!editing && (
          <div className="space-y-2">
            <Label htmlFor="module-code">{t("modules.code")}</Label>
            <Input id="module-code" required maxLength={100} pattern="[a-z][a-z0-9_]*" title={t("modules.codeHint")} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="module-status">{t("modules.status")}</Label>
          <Select id="module-status" className="w-full" value={status} onChange={(e) => setStatus(e.target.value as Module["status"])}>
            <option value="active">{t("modules.active")}</option>
            <option value="inactive">{t("modules.inactive")}</option>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="module-description">{t("modules.description")}</Label>
        <Input id="module-description" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      {!editing && <p className="text-xs text-muted-foreground">{t("modules.codeHint")}</p>}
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
