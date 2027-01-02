"use client";

import { useState } from "react";
import { ContactRound, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { ExcelActions } from "@/components/dashboard/excel/excel-actions";
import { CustomerDialog } from "@/components/dashboard/finance/customer-dialog";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type Customer } from "@/lib/api";
import { customerImport, exportCustomers } from "@/lib/excel/specs/finance";
import { bothNames, nameOf } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

export default function CustomersPage() {
  const t = useT();
  const lang = useLang();
  const confirm = useConfirm();
  const { me } = useMe();
  const canManage = me?.permissions.includes("customers.manage") ?? false;
  const { data, error, reload } = useApi(() => api.finance.customers.list(), [], { keepPrevious: true });
  const [editing, setEditing] = useState<Customer | "new" | null>(null);

  async function change(work: () => Promise<unknown>, message: string) {
    try {
      await work();
      notifySuccess(message);
    } catch (err) {
      notifyError(err);
    }
    reload();
  }

  async function remove(customer: Customer) {
    const ok = await confirm({
      title: t("finance.customers.deleteTitle", { name: nameOf(lang, customer) }),
      description: t("finance.customers.deleteBody"),
      confirmLabel: t("common.action.delete"),
      destructive: true,
    });
    if (ok) change(() => api.finance.customers.remove(customer.id), t("common.message.deleted"));
  }

  const columns: DataTableColumn<Customer>[] = [
    {
      id: "name",
      header: t("common.field.name"),
      primary: true,
      cell: (c) => (
        <div className="flex flex-col leading-tight">
          <span className="font-medium">{nameOf(lang, c)}</span>
          <span className="text-xs text-muted-foreground">{t(`finance.customers.${c.kind}`)}</span>
        </div>
      ),
      sortValue: (c) => nameOf(lang, c),
      searchValue: (c) => bothNames(c),
    },
    { id: "phone", header: t("common.field.phone"), cell: (c) => c.phone ?? "", searchValue: (c) => c.phone ?? "" },
    { id: "tin", header: t("finance.word.vatTin"), cell: (c) => c.vat_tin ?? "", searchValue: (c) => c.vat_tin ?? "" },
    { id: "invoices", header: t("finance.customers.invoices"), cell: (c) => <span className="tabular-nums">{c.invoices_count ?? 0}</span>, sortValue: (c) => c.invoices_count ?? 0 },
    {
      id: "status",
      header: t("common.field.status"),
      cell: (c) => <Badge variant={c.is_active ? "success" : "secondary"}>{c.is_active ? t("common.status.active") : t("finance.word.hidden")}</Badge>,
    },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader
          title={t("finance.customers.title")}
          description={t("finance.customers.description")}
          action={
            <div className="flex flex-wrap gap-2">
              <ExcelActions onExport={exportCustomers} importSpec={canManage ? customerImport : undefined} onImported={reload} />
              {canManage && (
                <Button onClick={() => setEditing("new")}>
                  <Plus className="size-4" />
                  {t("finance.customers.add")}
                </Button>
              )}
            </div>
          }
        />
        {error && <Alert variant="destructive">{error}</Alert>}
        <DataTable
          data={error ? [] : data}
          getRowId={(c) => c.id}
          columns={columns}
          searchPlaceholder={t("finance.customers.search")}
          emptyState={{ icon: ContactRound, title: t("finance.customers.emptyTitle"), description: t("finance.customers.emptyDescription") }}
          rowActions={
            canManage
              ? (c) => (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setEditing(c)}>
                      <Pencil className="size-3.5" />
                      {t("common.action.edit")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => change(() => api.finance.customers.update(c.id, { ...c, is_active: !c.is_active }), t("common.message.saved"))}>
                      {c.is_active ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      {c.is_active ? t("finance.word.hide") : t("finance.word.show")}
                    </Button>
                    {!c.invoices_count && (
                      <Button variant="destructive" size="sm" onClick={() => remove(c)}>
                        <Trash2 className="size-3.5" />
                        {t("common.action.delete")}
                      </Button>
                    )}
                  </>
                )
              : undefined
          }
        />
        {editing && <CustomerDialog customer={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      </div>
    </div>
  );
}
