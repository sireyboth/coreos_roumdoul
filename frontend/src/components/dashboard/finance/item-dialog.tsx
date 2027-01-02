"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ChoiceCards, FormField, ToggleRow } from "@/components/dashboard/shared/form-section";
import { SELECT_CLASS } from "@/components/dashboard/finance/shared";
import { api, ApiError, type Currency, type FinanceItem } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { notifySuccess } from "@/lib/notify";

/** Add or edit a saved product or service. */
export function ItemDialog({ item, onClose, onSaved }: { item: FinanceItem | null; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [form, setForm] = useState({
    kind: item?.kind ?? ("product" as FinanceItem["kind"]),
    name_en: item?.name_en ?? "",
    name_km: item?.name_km ?? "",
    unit: item?.unit ?? "",
    unit_price: item ? String(Number(item.unit_price)) : "",
    currency: item?.currency ?? ("USD" as Currency),
    taxable: item?.taxable ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const data = { ...form, name_en: form.name_en.trim() || null, name_km: form.name_km.trim() || null, unit: form.unit.trim() || null };
    try {
      await (item ? api.finance.items.update(item.id, data) : api.finance.items.create(data));
      notifySuccess(t("finance.items.saved"));
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent variant="drawer">
        <DialogHeader icon={Package} tone="amber">
          <DialogTitle>{item ? t("finance.items.editTitle") : t("finance.items.addTitle")}</DialogTitle>
          <DialogDescription>{t("finance.items.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <ChoiceCards
            name="item-kind"
            value={form.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { value: "product", label: t("finance.items.product") },
              { value: "service", label: t("finance.items.service") },
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="item-name-en" label={t("finance.word.nameEn")}>
              <Input id="item-name-en" required={!form.name_km.trim()} maxLength={255} value={form.name_en} onChange={(e) => set({ name_en: e.target.value })} />
            </FormField>
            <FormField id="item-name-km" label={t("finance.word.nameKm")}>
              <Input id="item-name-km" maxLength={255} value={form.name_km} onChange={(e) => set({ name_km: e.target.value })} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="item-price" label={t("finance.items.price")}>
              <Input id="item-price" required type="number" min="0" step="0.0001" inputMode="decimal" value={form.unit_price} onChange={(e) => set({ unit_price: e.target.value })} />
            </FormField>
            <FormField id="item-currency" label={t("common.field.currency")}>
              <select id="item-currency" className={SELECT_CLASS} value={form.currency} onChange={(e) => set({ currency: e.target.value as Currency })}>
                <option value="USD">USD</option>
                <option value="KHR">KHR</option>
              </select>
            </FormField>
            <FormField id="item-unit" label={t("finance.form.unit")}>
              <Input id="item-unit" maxLength={30} value={form.unit} onChange={(e) => set({ unit: e.target.value })} />
            </FormField>
          </div>
          <ToggleRow id="item-taxable" label={t("finance.form.taxable")} checked={form.taxable} onChange={(taxable) => set({ taxable })} />
          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>{t("common.action.cancel")}</DialogClose>
            <Button type="submit" disabled={saving}>
              {t("common.action.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
