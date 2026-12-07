"use client";

import { useRef, useState } from "react";
import { XIcon } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  EmployeeFormFields,
  SECTION_LOOK,
  countMissing,
  countedFields,
  formFromEmployee,
  formSections,
  toPayload,
  type EmployeeForm,
  type SalaryAccess,
  type SectionKey,
} from "@/components/dashboard/employees/employee-form";
import { api, ApiError, type Branch, type Department, type Employee, type Team } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";

/**
 * Edit an employee's profile in a modal, one section at a time.
 *
 * - Opens on the section that was tapped; the pills at the top switch to
 *   another section without losing what was typed (one form for all).
 * - Save sends the whole form once, the same as the old edit page did.
 * - Phones: full screen, slides up from the bottom, Save stays above the
 *   keyboard — like a screen in a mobile app. Wider screens: a centred window.
 * - Closing with unsaved changes asks first.
 *
 * Mount it with `key` set to the employee id + open state so each opening
 * starts from the saved values.
 */
export function EmployeeEditDialog({
  employee,
  section,
  onClose,
  onSaved,
  branches,
  departments,
  teams,
  managers,
  salaryAccess,
}: {
  employee: Employee;
  // The section to open on; null = closed.
  section: SectionKey | null;
  onClose: () => void;
  onSaved: (updated: Employee) => void;
  branches: Branch[];
  departments: Department[];
  teams: Team[];
  // Null while loading or when the viewer can't pick a manager (the picker is then hidden).
  managers: { id: number; name: string }[] | null;
  salaryAccess: SalaryAccess;
}) {
  const t = useT();
  const confirm = useConfirm();
  const [form, setForm] = useState<EmployeeForm>(() => formFromEmployee(employee));
  const [active, setActive] = useState<SectionKey>(section ?? "name");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const idIsSignIn = employee.login?.method === "employee_id";
  // has_login without details means an older response — assume the safe case (email).
  const emailIsSignIn = employee.has_login && !idIsSignIn;

  const dirty = JSON.stringify(form) !== JSON.stringify(formFromEmployee(employee));
  const sections = formSections(salaryAccess);
  const counted = countedFields(form, { hasDepartments: departments.length > 0, salary: salaryAccess });
  const look = SECTION_LOOK[active];

  function switchTo(key: SectionKey) {
    setActive(key);
    setError(null);
    bodyRef.current?.scrollTo({ top: 0 });
  }

  async function requestClose() {
    if (saving) return;
    if (dirty) {
      const ok = await confirm({
        title: t("employees.editDialog.discardTitle"),
        description: t("employees.editDialog.discardHint"),
        confirmLabel: t("employees.editDialog.discard"),
        destructive: true,
      });
      if (!ok) return;
    }
    onClose();
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const payload = toPayload(form, { org: departments.length > 0 || teams.length > 0, manager: managers !== null, salary: salaryAccess === "edit" });
      // With an email login the email is their sign-in — it's changed from Users, not here.
      // (For an employee-ID login the email is only a contact detail, so it stays editable.)
      if (emailIsSignIn) delete payload.email;
      // Same for the ID they sign in with.
      if (idIsSignIn) delete payload.employee_code;

      const updated = await api.employees.update(employee.id, payload);
      notifySuccess(t("employees.profilePage.updated"));
      onSaved(updated);
      onClose();
    } catch (err) {
      notifyError(err);
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={section !== null} onOpenChange={(open) => !open && requestClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          // Header / scrolling body / footer, instead of the default padded grid.
          "flex flex-col gap-0 overflow-hidden p-0 sm:max-h-[min(88dvh,780px)] sm:max-w-2xl",
          // Phones: a full-screen sheet that slides up, like a mobile app screen.
          "max-sm:inset-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:ring-0",
          "max-sm:duration-200 max-sm:data-open:zoom-in-100 max-sm:data-open:slide-in-from-bottom max-sm:data-closed:zoom-out-100 max-sm:data-closed:slide-out-to-bottom",
        )}
      >
        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          {/* Header: which section, whose profile, close. */}
          <div className="flex items-center gap-3 border-b px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5 sm:pt-4">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl ring-1", look.tile)}>
              <look.icon className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <DialogTitle className="text-base font-semibold">{t(`employees.form.section.${active}.title`)}</DialogTitle>
              <DialogDescription className="truncate">{employee.name}</DialogDescription>
            </div>
            <Button type="button" variant="ghost" size="icon" className="rounded-full" onClick={requestClose} aria-label={t("common.action.close")}>
              <XIcon className="size-5" />
            </Button>
          </div>

          {/* Section pills: switch without closing; a dot marks what's still missing. */}
          <nav
            aria-label={t("employees.form.jumpTo")}
            className="flex shrink-0 gap-1.5 overflow-x-auto border-b bg-muted/30 px-4 py-2.5 [scrollbar-width:none] sm:px-5"
          >
            {sections.map((key) => {
              const item = SECTION_LOOK[key];
              const missing = countMissing(counted[key]);
              const current = key === active;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={current ? "step" : undefined}
                  onClick={() => switchTo(key)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition-colors",
                    current ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-muted-foreground ring-border hover:bg-muted hover:text-foreground",
                  )}
                >
                  <item.icon className="size-3.5" />
                  {t(`employees.form.section.${key}.title`)}
                  {missing > 0 && !current && <span className="size-1.5 rounded-full bg-amber-500" aria-label={t("employees.form.missing", { n: missing })} />}
                </button>
              );
            })}
          </nav>

          {/* Fields of the active section; only this part scrolls. */}
          <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
            <p className="mb-4 text-sm text-muted-foreground">{t(`employees.form.section.${active}.hint`)}</p>
            <EmployeeFormFields
              idPrefix="edit"
              only={active}
              form={form}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
              branches={branches}
              departments={departments}
              teams={teams}
              managers={managers ?? undefined}
              selfId={employee.id}
              currentManager={employee.manager}
              emailDisabled={emailIsSignIn}
              emailHint={emailIsSignIn ? t("employees.profilePage.emailIsSignIn") : undefined}
              codeDisabled={idIsSignIn}
              codeHint={idIsSignIn ? t("employees.profilePage.idIsSignIn") : undefined}
              salary={salaryAccess}
            />
            {active === "job" && <p className="mt-4 text-xs text-muted-foreground">{t("employees.profilePage.branchMoveHint")}</p>}
            {error && (
              <Alert variant="destructive" className="mt-4">
                {error}
              </Alert>
            )}
          </div>

          {/* Footer: always in reach of the thumb, above the phone's home bar. */}
          <div className="flex shrink-0 items-center gap-2 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:bg-muted/40 sm:px-5 sm:py-3">
            <p className={cn("hidden min-w-0 flex-1 items-center gap-2 text-sm sm:flex", dirty ? "font-medium" : "text-muted-foreground")}>
              {dirty && <span className="size-2 shrink-0 rounded-full bg-amber-500" />}
              {dirty ? t("employees.form.unsaved") : t("employees.form.upToDate")}
            </p>
            <Button type="button" variant="outline" className="h-11 flex-1 sm:h-9 sm:flex-none" onClick={requestClose} disabled={saving}>
              {t("common.action.cancel")}
            </Button>
            <Button type="submit" className="h-11 flex-[2] sm:h-9 sm:flex-none" disabled={saving || !dirty || !form.name.trim()}>
              {saving ? t("common.message.saving") : t("common.action.saveChanges")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
