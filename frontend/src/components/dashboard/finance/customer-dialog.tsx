"use client";

import { useRef, useState } from "react";
import { ContactRound, ImagePlus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceCards, FormField } from "@/components/dashboard/shared/form-section";
import { useApi } from "@/hooks/use-api";
import { api, ApiError, type Customer, type CustomerInput } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

type TextField = Exclude<keyof CustomerInput, "kind" | "is_active">;
const TEXT_FIELDS: TextField[] = ["name_en", "name_km", "contact_en", "contact_km", "phone", "email", "address_en", "address_km", "vat_tin", "notes"];

/** Add or edit a customer. Opened from the customer list and from inside an invoice. */
export function CustomerDialog({ customer, onClose, onSaved }: { customer: Customer | null; onClose: () => void; onSaved: (customer: Customer) => void }) {
  const t = useT();
  const [kind, setKind] = useState<Customer["kind"]>(customer?.kind ?? "company");
  const [text, setText] = useState(() => Object.fromEntries(TEXT_FIELDS.map((key) => [key, customer?.[key] ?? ""])) as Record<TextField, string>);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const bind = (key: TextField) => ({ id: `customer-${key}`, value: text[key], onChange: (e: { target: { value: string } }) => setText((now) => ({ ...now, [key]: e.target.value })) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // It may sit inside the invoice form; saving a customer must not submit the invoice too.
    e.stopPropagation();
    setError(null);
    setSaving(true);
    const data = { kind, ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, text[key].trim() || null])) } as CustomerInput;
    try {
      const saved = customer ? await api.finance.customers.update(customer.id, data) : await api.finance.customers.create(data);
      notifySuccess(t("finance.customers.saved"));
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent variant="drawer">
        <DialogHeader icon={ContactRound} tone="sky">
          <DialogTitle>{customer ? t("finance.customers.editTitle") : t("finance.customers.addTitle")}</DialogTitle>
          <DialogDescription>{t("finance.customers.formDescription")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <ChoiceCards
            name="customer-kind"
            value={kind}
            onChange={setKind}
            options={[
              { value: "company", label: t("finance.customers.company") },
              { value: "individual", label: t("finance.customers.individual") },
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="customer-name_en" label={t("finance.word.nameEn")}>
              <Input {...bind("name_en")} required={!text.name_km.trim()} maxLength={255} />
            </FormField>
            <FormField id="customer-name_km" label={t("finance.word.nameKm")}>
              <Input {...bind("name_km")} maxLength={255} />
            </FormField>
            <FormField id="customer-phone" label={t("common.field.phone")}>
              <Input {...bind("phone")} type="tel" maxLength={50} />
            </FormField>
            <FormField id="customer-email" label={t("common.field.email")}>
              <Input {...bind("email")} type="email" maxLength={255} />
            </FormField>
            <FormField id="customer-vat_tin" label={t("finance.word.vatTin")}>
              <Input {...bind("vat_tin")} maxLength={50} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="customer-address_en" label={t("finance.word.addressEn")}>
              <Textarea {...bind("address_en")} maxLength={500} />
            </FormField>
            <FormField id="customer-address_km" label={t("finance.word.addressKm")}>
              <Textarea {...bind("address_km")} maxLength={500} />
            </FormField>
            {kind === "company" && (
              <>
                <FormField id="customer-contact_en" label={t("finance.customers.contactEn")}>
                  <Input {...bind("contact_en")} maxLength={255} />
                </FormField>
                <FormField id="customer-contact_km" label={t("finance.customers.contactKm")}>
                  <Input {...bind("contact_km")} maxLength={255} />
                </FormField>
              </>
            )}
          </div>
          <FormField id="customer-notes" label={t("finance.customers.notes")} hint={t("finance.customers.notesHint")}>
            <Textarea {...bind("notes")} maxLength={2000} />
          </FormField>
          {customer && <CustomerLogo id={customer.id} onChanged={onSaved} />}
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

/** Saved as soon as it is chosen, apart from the rest of the form. */
function CustomerLogo({ id, onChanged }: { id: number; onChanged: (customer: Customer) => void }) {
  const t = useT();
  const { data, reload } = useApi(() => api.finance.customers.get(id), [id]);
  const file = useRef<HTMLInputElement>(null);

  async function change(work: () => Promise<unknown>) {
    try {
      await work();
      reload();
      onChanged(await api.finance.customers.get(id));
    } catch (err) {
      notifyError(err);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
      {data?.logo && <img src={data.logo} alt={t("finance.customers.logo")} className="h-12 max-w-32 rounded bg-white object-contain" />}
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label={t("finance.customers.addLogo")}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (chosen) change(() => api.finance.customers.uploadLogo(id, chosen));
        }}
      />
      <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}>
        <ImagePlus className="size-3.5" />
        {t("finance.customers.addLogo")}
      </Button>
      {data?.logo && (
        <Button type="button" variant="ghost" size="sm" onClick={() => change(() => api.finance.customers.removeLogo(id))}>
          <Trash2 className="size-3.5" />
          {t("finance.customers.removeLogo")}
        </Button>
      )}
    </div>
  );
}
