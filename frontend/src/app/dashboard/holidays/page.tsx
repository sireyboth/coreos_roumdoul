"use client";

import { useEffect, useState } from "react";
import { Flag, PartyPopper, Pencil, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExcelActions } from "@/components/dashboard/excel/excel-actions";
import { KhmerHolidayImportDialog } from "@/components/dashboard/schedules/khmer-holiday-import-dialog";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { useMe } from "@/contexts/me-context";
import { api, ApiError, Holiday } from "@/lib/api";
import { dateOnly } from "@/lib/date";
import { exportHolidays, holidayImport } from "@/lib/excel/specs/time";
import { useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

function HolidayFormDialog({
  holiday,
  open,
  onOpenChange,
  onSaved,
}: {
  holiday: Holiday | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(holiday?.name ?? "");
  const [date, setDate] = useState(holiday ? dateOnly(holiday.date) : "");
  const [recurring, setRecurring] = useState(holiday?.is_recurring_yearly ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const payload = { name, date, is_recurring_yearly: recurring };

    try {
      if (holiday) {
        await api.holidays.update(holiday.id, payload);
        notifySuccess(t("calendar.holidays.updated"));
      } else {
        await api.holidays.create(payload);
        notifySuccess(t("calendar.holidays.added"));
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      notifyError(err);
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="drawer">
        <DialogHeader icon={PartyPopper} tone="rose">
          <DialogTitle>{holiday ? t("calendar.holidays.editTitle", { name: holiday.name }) : t("calendar.holidays.addTitle")}</DialogTitle>
          <DialogDescription>{t("calendar.holidays.formText")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">{t("common.field.name")}</Label>
            <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="date">{t("common.field.date")}</Label>
            <Input id="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
              className="size-4 rounded border-input"
            />
            {t("calendar.holidays.repeats")}
          </label>
          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>{t("common.action.cancel")}</DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? t("common.message.saving") : holiday ? t("common.action.saveChanges") : t("calendar.holidays.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function HolidaysPage() {
  const { me } = useMe();
  const t = useT();
  const confirm = useConfirm();
  const [holidays, setHolidays] = useState<Holiday[] | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  // Bumped on every open so the form always starts from fresh values.
  const [formKey, setFormKey] = useState(0);
  const [importOpen, setImportOpen] = useState(false);

  function load() {
    api.holidays.list().then((res) => setHolidays(res.data)).catch(() => setHolidays([]));
  }

  useEffect(() => {
    load();
  }, []);

  function openForm(holiday: Holiday | null) {
    setEditing(holiday);
    setFormKey((key) => key + 1);
    setFormOpen(true);
  }

  async function handleDelete(holiday: Holiday) {
    const ok = await confirm({
      title: t("calendar.holidays.deleteTitle", { name: holiday.name }),
      description: t("calendar.holidays.deleteText"),
      destructive: true,
    });
    if (!ok) return;

    try {
      await api.holidays.remove(holiday.id);
      notifySuccess(t("calendar.holidays.deleted", { name: holiday.name }));
    } catch (err) {
      notifyError(err);
    }
    load();
  }

  const canManage = me?.permissions.includes("holidays.manage") ?? false;

  const columns: DataTableColumn<Holiday>[] = [
    {
      id: "name",
      header: t("common.field.name"),
      primary: true,
      cell: (holiday) => <span className="font-medium">{holiday.name}</span>,
      sortValue: (holiday) => holiday.name,
      searchValue: (holiday) => holiday.name,
    },
    {
      id: "date",
      header: t("common.field.date"),
      cell: (holiday) => <span className="text-muted-foreground">{dateOnly(holiday.date)}</span>,
      sortValue: (holiday) => dateOnly(holiday.date),
    },
    {
      id: "recurs",
      header: t("calendar.holidays.colRecurs"),
      cell: (holiday) =>
        holiday.is_recurring_yearly ? <Badge variant="outline">{t("calendar.holidays.yearly")}</Badge> : <span className="text-muted-foreground">—</span>,
    },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader
          title={t("calendar.holidays.title")}
          description={t("calendar.holidays.description")}
          action={
            <div className="flex flex-wrap gap-2">
              <ExcelActions onExport={exportHolidays} importSpec={canManage ? holidayImport : undefined} onImported={load} />
              {canManage && (
                <>
                  <Button variant="outline" onClick={() => setImportOpen(true)}>
                    <Flag className="size-4" />
                    {t("calendar.holidays.importCambodian")}
                  </Button>
                  <Button onClick={() => openForm(null)}>
                    <Plus className="size-4" />
                    {t("calendar.holidays.add")}
                  </Button>
                </>
              )}
            </div>
          }
        />

        <DataTable
          data={holidays}
          getRowId={(holiday) => holiday.id}
          columns={columns}
          searchPlaceholder={t("calendar.holidays.search")}
          emptyState={{
            icon: PartyPopper,
            title: t("calendar.holidays.emptyTitle"),
            description: t("calendar.holidays.emptyText"),
          }}
          rowActions={
            canManage
              ? (holiday) => (
                  <>
                    <Button variant="outline" size="sm" onClick={() => openForm(holiday)}>
                      <Pencil className="size-3.5" />
                      {t("common.action.edit")}
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => handleDelete(holiday)}>
                      <Trash2 className="size-3.5" />
                      {t("common.action.delete")}
                    </Button>
                  </>
                )
              : undefined
          }
        />
      </div>

      <KhmerHolidayImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        existingDates={new Set((holidays ?? []).map((h) => dateOnly(h.date)))}
        onImported={load}
      />
      <HolidayFormDialog key={formKey} holiday={editing} open={formOpen} onOpenChange={setFormOpen} onSaved={load} />
    </div>
  );
}
