"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Mail, Pencil, Phone, XIcon, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeAvatar } from "@/components/dashboard/employees/employee-avatar";
import { EmployeeEditDialog, SHEET_DIALOG_CLASS } from "@/components/dashboard/employees/employee-edit-dialog";
import {
  Progress,
  SECTION_LOOK,
  countMissing,
  countedFields,
  formFromEmployee,
  formSections,
  formatSalary,
  hasLeft,
  labelIn,
  statusVariant,
  type SalaryAccess,
  type SectionKey,
} from "@/components/dashboard/employees/employee-form";
import { EmployeeProfileSections } from "@/components/dashboard/employees/employee-profile-sections";
import { KbachCorner } from "@/components/dashboard/shared/kbach";
import { api, type Branch, type Department, type Employee, type Team } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { notifyError } from "@/lib/notify";
import { cn } from "@/lib/utils";

type TabKey = "overview" | "job" | "personal" | "pay";

// The drawer's tabs and the form sections each one shows. Tabs left with no
// section the viewer may see (Pay without salary access) are hidden.
const TABS: { key: TabKey; sections: SectionKey[] }[] = [
  { key: "overview", sections: ["name", "contact", "other"] },
  { key: "job", sections: ["job"] },
  { key: "personal", sections: ["personal", "documents"] },
  { key: "pay", sections: ["pay"] },
];

/** Time with the company, "2y 3m"; up to their last day if they have left. Null without a hire date. */
function tenure(e: Employee, t: ReturnType<typeof useT>): string | null {
  if (!e.hire_date) return null;
  const start = new Date(e.hire_date.slice(0, 10) + "T00:00:00");
  const end = hasLeft(e.employment_status) && e.termination_date ? new Date(e.termination_date.slice(0, 10) + "T00:00:00") : new Date();
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  if (end.getDate() < start.getDate()) months -= 1;
  if (months < 1) return t("employees.editDialog.tenureNew");
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return t("employees.editDialog.tenureM", { m });
  return m === 0 ? t("employees.editDialog.tenureY", { y }) : t("employees.editDialog.tenureYm", { y, m });
}

/** A "Call" / "Email" link in the hero: soft brand tint, the number or address beside it on wider screens. */
function ContactPill({ href, icon: Icon, label, detail }: { href: string; icon: LucideIcon; label: string; detail: string }) {
  return (
    <a
      href={href}
      className="inline-flex h-9 max-w-full items-center gap-2 rounded-full bg-brand/10 px-3.5 text-sm font-medium text-brand ring-1 ring-brand/15 transition-colors hover:bg-brand/15 active:bg-brand/20"
    >
      <Icon className="size-4 shrink-0" />
      {label}
      <span className="truncate font-normal text-ink-muted max-sm:hidden">{detail}</span>
    </a>
  );
}

/** Overview tab: the sections with empty fields; each row opens the editor on that section. */
function MissingList({
  sections,
  counted,
  onEdit,
}: {
  sections: SectionKey[];
  counted: Record<SectionKey, string[]>;
  onEdit: (section: SectionKey) => void;
}) {
  const t = useT();
  return (
    <section className="overflow-hidden rounded-2xl border border-amber-500/20 bg-amber-500/5">
      <div className="px-4 pt-3.5 pb-2">
        <h3 className="text-sm font-semibold text-ink">{t("employees.editDialog.stillMissing")}</h3>
        <p className="text-xs text-ink-muted">{t("employees.editDialog.stillMissingHint")}</p>
      </div>
      <ul className="divide-y divide-amber-500/10">
        {sections.map((key) => {
          const look = SECTION_LOOK[key];
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onEdit(key)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-amber-500/10 active:bg-amber-500/15"
              >
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg ring-1", look.tile)}>
                  <look.icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{t(`employees.form.section.${key}.title`)}</span>
                <Progress missing={countMissing(counted[key])} total={counted[key].length} />
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Look at and edit an employee from the list, without leaving it.
 *
 * - "preview": a brand hero (photo, name, status, Call/Email), key facts
 *   (ID, time with us, salary, how complete the profile is) and tabs
 *   (Overview / Job / Personal / Pay) of read-only section cards.
 *   Edit, or tapping a card, switches to the edit modal on that section.
 * - Opened with `startSection`, it goes straight to the edit modal (the
 *   pencil on a list card); closing it then closes everything.
 * - "Open full profile" goes to the employee page for schedule, pay,
 *   password, ID card and the rest.
 *
 * The list sends a slimmer employee, so the full record is fetched here.
 * Mount with a `key` per opening so each one starts fresh.
 */
export function EmployeeQuickView({
  employee: listRow,
  startSection,
  onClose,
  onChanged,
  branches,
  departments,
  teams,
  salaryAccess,
}: {
  employee: Employee;
  // Leave out to open on the preview.
  startSection?: SectionKey;
  onClose: () => void;
  // After a save, so the list can refresh.
  onChanged: (updated: Employee) => void;
  branches: Branch[];
  departments: Department[];
  teams: Team[];
  salaryAccess: SalaryAccess;
}) {
  const t = useT();
  const lang = useLang();
  const [full, setFull] = useState<Employee | null>(null);
  const [managers, setManagers] = useState<{ id: number; name: string }[] | null>(null);
  // "preview", or the section the edit modal is open on.
  const [view, setView] = useState<"preview" | SectionKey>(startSection ?? "preview");
  // Each opening of the edit modal starts from the saved values.
  const [editOpens, setEditOpens] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  // Pencil on the list: edit only, no preview to go back to.
  const editOnly = startSection !== undefined;
  // Closing plays the slide-out first; the parent is told (and unmounts this)
  // only once the animation has finished. Unmounting at once would skip it.
  const [closing, setClosing] = useState(false);
  const close = () => setClosing(true);

  useEffect(() => {
    let cancelled = false;
    api.employees
      .get(listRow.id)
      .then((e) => !cancelled && setFull(e))
      .catch((err) => {
        if (cancelled) return;
        notifyError(err);
        close();
      });
    api.employees
      .all()
      .then((list) => !cancelled && setManagers(list.map((e) => ({ id: e.id, name: e.name }))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Loaded once per opening (the parent remounts this with a new key).
  }, [listRow.id]);

  function edit(section: SectionKey) {
    setEditOpens((n) => n + 1);
    setView(section);
  }

  // Shown from the list row until the full record arrives.
  const shown = full ?? listRow;
  const previewOpen = view === "preview" && !closing;
  const hasDepartments = departments.length > 0;

  // Sections the viewer may see (Pay only with salary access), grouped into tabs.
  const visible = formSections(salaryAccess);
  const tabs = TABS.map((tab) => ({ ...tab, sections: tab.sections.filter((s) => visible.includes(s)) })).filter((tab) => tab.sections.length > 0);

  // What's still empty, per section and in all (needs the full record).
  const counted = full ? countedFields(formFromEmployee(full), { hasDepartments, salary: salaryAccess }) : null;
  const missingBy = (key: SectionKey) => (counted ? countMissing(counted[key]) : 0);
  const totalFields = counted ? visible.reduce((n, key) => n + counted[key].length, 0) : 0;
  const totalMissing = visible.reduce((n, key) => n + missingBy(key), 0);
  const percent = totalFields > 0 ? Math.round(((totalFields - totalMissing) / totalFields) * 100) : null;

  const stats = [
    { label: t("employees.editDialog.stat.code"), value: shown.employee_code },
    { label: t("employees.editDialog.stat.tenure"), value: tenure(shown, t) },
    ...(salaryAccess !== "none"
      ? [{ label: t("employees.editDialog.stat.salary"), value: shown.base_salary ? formatSalary(shown.base_salary, shown.salary_currency) : null }]
      : []),
  ];

  return (
    <>
      <Dialog
        open={previewOpen}
        onOpenChange={(open) => !open && close()}
        // Also fires when the preview hands over to the edit modal, hence the `closing` check.
        onOpenChangeComplete={(open) => !open && closing && onClose()}
      >
        {/* Same width as the edit modal, so switching between them doesn't jump. */}
        <DialogContent showCloseButton={false} className={cn(SHEET_DIALOG_CLASS, "sm:max-w-3xl")}>
          {/* Close floats over the hero, so it stays put while the page scrolls under it. */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-30 rounded-full bg-surface/80 shadow-sm backdrop-blur hover:bg-surface"
            onClick={close}
            aria-label={t("common.action.close")}
          >
            <XIcon className="size-5" />
          </Button>

          {/* Everything above the footer scrolls together; the tab bar sticks to the top. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {/* Hero: who they are, on the brand surface with the kbach corner. */}
            <header className="relative isolate overflow-hidden border-b border-surface-border bg-surface px-4 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))] pb-5 sm:px-6 sm:pt-6">
              <KbachCorner />
              <div className="flex items-center gap-4 pr-10">
                <EmployeeAvatar
                  name={shown.name}
                  photoUrl={shown.photo_url}
                  className="size-16 text-xl shadow-md ring-4 ring-background sm:size-20 sm:text-2xl"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <DialogTitle className="text-lg leading-tight font-semibold text-ink sm:text-xl">
                    <span className="block truncate">{shown.name}</span>
                    {shown.name_km && (
                      <span lang="km" className="block truncate text-sm font-normal text-ink-muted">
                        {shown.name_km}
                      </span>
                    )}
                  </DialogTitle>
                  <DialogDescription render={<div />} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted">
                    <Badge variant={statusVariant(shown.employment_status)}>{labelIn(lang, "status", shown.employment_status)}</Badge>
                    <span className="truncate text-sm">{[shown.job_title, shown.branch?.name].filter(Boolean).join(" · ")}</span>
                  </DialogDescription>
                </div>
              </div>

              {/* Reach them in one tap; only the ways we have. */}
              {(shown.phone || shown.email) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {shown.phone && (
                    <ContactPill href={`tel:${shown.phone.replace(/\s+/g, "")}`} icon={Phone} label={t("employees.editDialog.call")} detail={shown.phone} />
                  )}
                  {shown.email && <ContactPill href={`mailto:${shown.email}`} icon={Mail} label={t("employees.editDialog.sendEmail")} detail={shown.email} />}
                </div>
              )}
            </header>

            {/* Key facts at a glance. */}
            <div className={cn("grid gap-2 px-4 pt-4 sm:px-6", stats.length === 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
              {stats.map((s) => (
                <div key={s.label} className="min-w-0 rounded-2xl border border-surface-border bg-surface px-3 py-2.5">
                  <p className="truncate text-xs text-ink-muted">{s.label}</p>
                  <p className={cn("mt-0.5 truncate text-sm font-semibold tabular-nums text-ink", !s.value && "font-normal text-muted-foreground/70")}>
                    {s.value || "—"}
                  </p>
                </div>
              ))}
              <div className="min-w-0 rounded-2xl border border-surface-border bg-surface px-3 py-2.5">
                <p className="truncate text-xs text-ink-muted">{t("employees.editDialog.stat.complete")}</p>
                {percent === null ? (
                  <Skeleton className="mt-1.5 h-4 w-12" />
                ) : (
                  <>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{percent}%</p>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/10">
                      <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${percent}%` }} />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Tabs: a segmented control that sticks while the details scroll. */}
            <div className="sticky top-0 z-20 bg-background/85 px-4 pt-4 pb-3 backdrop-blur sm:px-6">
              <div role="tablist" className="flex gap-1 overflow-x-auto rounded-full bg-ink/5 p-1 [scrollbar-width:none]">
                {tabs.map((tab) => {
                  const active = tab.key === activeTab;
                  const needsWork = tab.sections.some((s) => missingBy(s) > 0);
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.key)}
                      className={cn(
                        "relative flex h-9 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-all",
                        active ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink",
                      )}
                    >
                      {t(`employees.editDialog.tab.${tab.key}`)}
                      {needsWork && <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* The open tab's details. */}
            <div role="tabpanel" className="flex flex-col gap-4 px-4 pb-6 sm:px-6">
              {full ? (
                <>
                  {activeTab === "overview" && totalMissing > 0 && (
                    <MissingList sections={visible.filter((s) => missingBy(s) > 0)} counted={counted!} onEdit={edit} />
                  )}
                  <EmployeeProfileSections
                    employee={full}
                    salaryAccess={salaryAccess}
                    hasDepartments={hasDepartments}
                    onEdit={edit}
                    only={tabs.find((tab) => tab.key === activeTab)?.sections ?? []}
                    className="2xl:grid-cols-1"
                  />
                </>
              ) : (
                <>
                  <Skeleton className="h-36 w-full rounded-2xl" />
                  <Skeleton className="h-28 w-full rounded-2xl" />
                </>
              )}
            </div>
          </div>

          {/* Footer: full profile + edit, in thumb reach on a phone. */}
          <div className="flex shrink-0 items-center gap-2 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3">
            <Button
              variant="outline"
              className="h-11 flex-1 sm:h-9 sm:flex-none"
              render={<Link href={`/dashboard/employees/${listRow.id}`} />}
              nativeButton={false}
            >
              <ArrowUpRight className="size-4" />
              {t("employees.editDialog.openProfile")}
            </Button>
            <Button
              className="h-11 flex-1 sm:ml-auto sm:h-9 sm:flex-none"
              disabled={!full}
              // Edit starts on the open tab's first section.
              onClick={() => edit(tabs.find((tab) => tab.key === activeTab)?.sections[0] ?? "name")}
            >
              <Pencil className="size-4" />
              {t("common.action.edit")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* From the pencil it opens at once and fills in when the full record arrives. */}
      {(full || editOnly) && (
        <EmployeeEditDialog
          key={editOpens}
          employee={full ?? listRow}
          loading={!full}
          section={view === "preview" || closing ? null : view}
          // Back to the preview, or all the way out when opened from the pencil.
          onClose={() => (editOnly ? close() : setView("preview"))}
          onClosed={() => closing && onClose()}
          onSaved={(updated) => {
            setFull(updated);
            onChanged(updated);
          }}
          branches={branches}
          departments={departments}
          teams={teams}
          managers={managers}
          salaryAccess={salaryAccess}
        />
      )}
    </>
  );
}
