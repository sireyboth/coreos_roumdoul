"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, CircleDollarSign, Hash, ImagePlus, ListChecks, Palette, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceCards, FormField, FormSection, ToggleRow } from "@/components/dashboard/shared/form-section";
import { VAT_FIELDS } from "@/components/dashboard/finance/invoice-form";
import { InvoicePreview, SELECT_CLASS } from "@/components/dashboard/finance/shared";
import { api, ApiError, type Currency, type FinanceSettings, type FinanceSettingsInput, type InvoiceField, type InvoiceLook } from "@/lib/api";
import { nameOf } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

type Props = { settings: FinanceSettings; canEdit: boolean; onSaved: (settings: FinanceSettings) => void };

/** The colours on offer: all dark enough for white text and clear on paper. */
const COLOURS = [
  { value: "#14532d", name: "green" },
  { value: "#0f766e", name: "teal" },
  { value: "#1e3a8a", name: "navy" },
  { value: "#4338ca", name: "indigo" },
  { value: "#6b21a8", name: "purple" },
  { value: "#b91c1c", name: "red" },
  { value: "#92400e", name: "brown" },
  { value: "#1f2937", name: "black" },
] as const;

/** Template, colour, language and the printed fields, with a live sample beside them. */
export function LookSettings({ settings, canEdit, onSaved }: Props) {
  const t = useT();
  const lang = useLang();
  const [look, setLook] = useState<InvoiceLook>({
    // A template the platform no longer offers can't be saved again: start from the first one on offer.
    template_code: settings.templates.some((x) => x.code === settings.template_code) ? settings.template_code : (settings.templates[0]?.code ?? ""),
    accent: settings.accent,
    language: settings.language,
    hidden_fields: settings.hidden_fields ?? [],
  });
  const [html, setHtml] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<InvoiceLook>) => setLook((now) => ({ ...now, ...changes }));

  const asked = JSON.stringify(look);
  useEffect(() => {
    if (!canEdit) return;
    let current = true;
    const timer = setTimeout(() => {
      api.finance.settings
        .preview(JSON.parse(asked))
        .then((result) => current && setHtml(result.html))
        .catch((err) => current && notifyError(err));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, canEdit, settings]);

  function toggle(field: InvoiceField, on: boolean) {
    set({ hidden_fields: on ? look.hidden_fields.filter((f) => f !== field) : [...look.hidden_fields, field] });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      onSaved(await api.finance.settings.saveLook(look));
      notifySuccess(t("finance.settings.saved"));
    } catch (err) {
      notifyError(err);
    }
    setSaving(false);
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <form onSubmit={submit}>
        <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-6">
          <FormSection icon={Palette} tone="from-indigo-500 to-violet-500" title={t("finance.settings.template")}>
            <ChoiceCards name="template" value={look.template_code} onChange={(template_code) => set({ template_code })} options={settings.templates.map((template) => ({ value: template.code, label: nameOf(lang, template) }))} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={t("finance.settings.colour")}>
                <div role="radiogroup" aria-label={t("finance.settings.colour")} className="flex flex-wrap gap-2">
                  {COLOURS.map(({ value, name }) => {
                    const chosen = look.accent.toLowerCase() === value;
                    const label = t(`finance.settings.colours.${name}`);
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={chosen}
                        aria-label={label}
                        title={label}
                        onClick={() => set({ accent: value })}
                        className={`flex size-9 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${chosen ? "ring-2 ring-primary" : "ring-1 ring-border"}`}
                        style={{ backgroundColor: value }}
                      >
                        {chosen && <Check className="size-4" />}
                      </button>
                    );
                  })}
                </div>
              </FormField>
              <FormField id="look-language" label={t("finance.settings.language")}>
                <select id="look-language" className={SELECT_CLASS} value={look.language} onChange={(e) => set({ language: e.target.value as InvoiceLook["language"] })}>
                  <option value="both">{t("finance.settings.languageBoth")}</option>
                  <option value="km">{t("finance.settings.languageKm")}</option>
                  <option value="en">{t("finance.settings.languageEn")}</option>
                </select>
              </FormField>
            </div>
          </FormSection>
          <FormSection icon={ListChecks} tone="from-sky-500 to-indigo-500" title={t("finance.settings.fields")} hint={t("finance.settings.fieldsHint")}>
            <div className="grid gap-2 sm:grid-cols-2">
              {settings.fields.map((field) => {
                const on = !look.hidden_fields.includes(field);
                return <ToggleRow key={field} id={`field-${field}`} label={t(`finance.field.${field}`)} hint={!on && VAT_FIELDS.includes(field) ? t("finance.settings.vatFieldOff") : undefined} checked={on} onChange={(next) => toggle(field, next)} disabled={!canEdit} />;
              })}
            </div>
          </FormSection>
          {canEdit && (
            <Button type="submit" className="w-fit" disabled={saving}>
              {t("common.action.saveChanges")}
            </Button>
          )}
        </fieldset>
      </form>
      {canEdit && (
        <div className="flex min-w-0 flex-col gap-2 xl:sticky xl:top-6">
          <h2 className="text-sm font-medium text-muted-foreground">{t("finance.settings.preview")}</h2>
          {html ? <InvoicePreview html={html} title={t("finance.settings.preview")} /> : <Skeleton className="h-96 w-full rounded-xl" />}
        </div>
      )}
    </div>
  );
}

/** Both forms below save the same settings; each one changes its part and sends the rest as it was. */
function useSettingsForm({ settings, onSaved }: Props) {
  const t = useT();
  const [form, setForm] = useState(() => ({
    name_en: settings.name_en ?? "",
    name_km: settings.name_km ?? "",
    address_en: settings.address_en ?? "",
    address_km: settings.address_km ?? "",
    phone: settings.phone ?? "",
    email: settings.email ?? "",
    vat_tin: settings.vat_tin ?? "",
    default_currency: settings.default_currency,
    default_exchange_rate: settings.default_exchange_rate ? String(Number(settings.default_exchange_rate)) : "",
    vat_rate: String(Number(settings.vat_rate)),
    due_days: String(settings.due_days),
    payment_terms: settings.payment_terms ?? "",
    notes: settings.notes ?? "",
    number_prefix: settings.number_prefix ?? "",
    number_padding: String(settings.number_padding),
    number_yearly: settings.number_yearly,
    next_number: String(settings.next_number),
  }));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const text = Object.fromEntries(
      (["name_en", "name_km", "address_en", "address_km", "phone", "email", "vat_tin", "default_exchange_rate", "payment_terms", "notes", "number_prefix"] as const).map((key) => [key, form[key].trim() || null]),
    );
    try {
      const saved = await api.finance.settings.save({
        ...text,
        default_currency: form.default_currency,
        vat_rate: form.vat_rate,
        due_days: Number(form.due_days),
        number_padding: Number(form.number_padding),
        number_yearly: form.number_yearly,
        // Sent only when it was changed: someone may have issued an invoice since this page opened.
        ...(form.next_number !== String(settings.next_number) ? { next_number: Number(form.next_number) } : {}),
      } as FinanceSettingsInput);
      onSaved(saved);
      set({ next_number: String(saved.next_number) });
      notifySuccess(t("finance.settings.saved"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
    }
    setSaving(false);
  }

  return { form, set, error, saving, submit };
}

export function CompanySettings(props: Props) {
  const t = useT();
  const { settings, canEdit, onSaved } = props;
  const { form, set, error, saving, submit } = useSettingsForm(props);
  const file = useRef<HTMLInputElement>(null);

  async function changeLogo(work: () => Promise<FinanceSettings>) {
    try {
      onSaved(await work());
      notifySuccess(t("finance.settings.saved"));
    } catch (err) {
      notifyError(err);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-4xl">
      <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-6">
        <FormSection icon={Building2} tone="from-sky-500 to-indigo-500" title={t("finance.settings.companySection")} hint={t("finance.settings.companyHint")}>
          <FormField label={t("finance.settings.logo")} hint={t("finance.settings.logoHint")}>
            <div className="flex flex-wrap items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
              {settings.logo && <img src={settings.logo} alt={t("finance.settings.logo")} className="h-16 max-w-40 rounded-lg border border-border bg-white object-contain p-1" />}
              <input
                ref={file}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label={t("finance.settings.uploadLogo")}
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  e.target.value = "";
                  if (chosen) changeLogo(() => api.finance.settings.uploadLogo(chosen));
                }}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}>
                <ImagePlus className="size-3.5" />
                {t("finance.settings.uploadLogo")}
              </Button>
              {settings.logo && (
                <Button type="button" variant="ghost" size="sm" onClick={() => changeLogo(() => api.finance.settings.removeLogo())}>
                  <Trash2 className="size-3.5" />
                  {t("finance.settings.removeLogo")}
                </Button>
              )}
            </div>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="company-name-en" label={t("finance.word.nameEn")}>
              <Input id="company-name-en" required={!form.name_km.trim()} maxLength={255} value={form.name_en} onChange={(e) => set({ name_en: e.target.value })} />
            </FormField>
            <FormField id="company-name-km" label={t("finance.word.nameKm")}>
              <Input id="company-name-km" maxLength={255} value={form.name_km} onChange={(e) => set({ name_km: e.target.value })} />
            </FormField>
            <FormField id="company-address-en" label={t("finance.word.addressEn")}>
              <Textarea id="company-address-en" maxLength={500} value={form.address_en} onChange={(e) => set({ address_en: e.target.value })} />
            </FormField>
            <FormField id="company-address-km" label={t("finance.word.addressKm")}>
              <Textarea id="company-address-km" maxLength={500} value={form.address_km} onChange={(e) => set({ address_km: e.target.value })} />
            </FormField>
            <FormField id="company-phone" label={t("common.field.phone")}>
              <Input id="company-phone" type="tel" maxLength={50} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
            </FormField>
            <FormField id="company-email" label={t("common.field.email")}>
              <Input id="company-email" type="email" maxLength={255} value={form.email} onChange={(e) => set({ email: e.target.value })} />
            </FormField>
            <FormField id="company-tin" label={t("finance.word.vatTin")}>
              <Input id="company-tin" maxLength={50} value={form.vat_tin} onChange={(e) => set({ vat_tin: e.target.value })} />
            </FormField>
          </div>
        </FormSection>
        <SaveRow canEdit={canEdit} error={error} saving={saving} />
      </fieldset>
    </form>
  );
}

export function NumberSettings(props: Props) {
  const t = useT();
  const { settings, canEdit } = props;
  const { form, set, error, saving, submit } = useSettingsForm(props);

  return (
    <form onSubmit={submit} className="max-w-4xl">
      <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-6">
        <FormSection icon={CircleDollarSign} tone="from-emerald-500 to-teal-500" title={t("finance.settings.defaultsSection")}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField id="tax-currency" label={t("finance.settings.currency")}>
              <select id="tax-currency" className={SELECT_CLASS} value={form.default_currency} onChange={(e) => set({ default_currency: e.target.value as Currency })}>
                <option value="USD">USD</option>
                <option value="KHR">KHR</option>
              </select>
            </FormField>
            <FormField id="tax-rate" label={t("finance.settings.rate")}>
              <Input id="tax-rate" type="number" min="1000" max="20000" step="0.01" inputMode="decimal" value={form.default_exchange_rate} onChange={(e) => set({ default_exchange_rate: e.target.value })} />
            </FormField>
            <FormField id="tax-vat" label={t("finance.settings.vatRate")}>
              <Input id="tax-vat" required type="number" min="0" max="100" step="0.01" inputMode="decimal" value={form.vat_rate} onChange={(e) => set({ vat_rate: e.target.value })} />
            </FormField>
            <FormField id="tax-due" label={t("finance.settings.dueDays")}>
              <Input id="tax-due" required type="number" min="0" max="365" value={form.due_days} onChange={(e) => set({ due_days: e.target.value })} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="tax-terms" label={t("finance.settings.terms")}>
              <Textarea id="tax-terms" maxLength={500} value={form.payment_terms} onChange={(e) => set({ payment_terms: e.target.value })} />
            </FormField>
            <FormField id="tax-notes" label={t("finance.settings.notes")}>
              <Textarea id="tax-notes" maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </FormField>
          </div>
        </FormSection>
        <FormSection icon={Hash} tone="from-amber-500 to-orange-500" title={t("finance.settings.numberSection")} hint={t("finance.settings.numberHint")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="number-prefix" label={t("finance.settings.prefix")} hint={t("finance.settings.prefixHint")}>
              <Input id="number-prefix" maxLength={12} pattern="[A-Z0-9][A-Z0-9\-]*" value={form.number_prefix} onChange={(e) => set({ number_prefix: e.target.value.toUpperCase() })} />
            </FormField>
            <FormField id="number-padding" label={t("finance.settings.padding")}>
              <Input id="number-padding" required type="number" min="1" max="8" value={form.number_padding} onChange={(e) => set({ number_padding: e.target.value })} />
            </FormField>
            <FormField id="number-next" label={t("finance.settings.next")} hint={t("finance.settings.nextHint")}>
              <Input id="number-next" required type="number" min="1" max="99999999" value={form.next_number} onChange={(e) => set({ next_number: e.target.value })} />
            </FormField>
          </div>
          <ToggleRow id="number-yearly" label={t("finance.settings.yearly")} hint={t("finance.settings.yearlyHint")} checked={form.number_yearly} onChange={(number_yearly) => set({ number_yearly })} disabled={!canEdit} />
          <Alert>{t("finance.settings.nextWillBe", { number: settings.next_number_preview })}</Alert>
        </FormSection>
        <SaveRow canEdit={canEdit} error={error} saving={saving} />
      </fieldset>
    </form>
  );
}

function SaveRow({ canEdit, error, saving }: { canEdit: boolean; error: string | null; saving: boolean }) {
  const t = useT();
  return (
    <>
      {error && <Alert variant="destructive">{error}</Alert>}
      {canEdit && (
        <Button type="submit" className="w-fit" disabled={saving}>
          {t("common.action.saveChanges")}
        </Button>
      )}
    </>
  );
}
