"use client";

import { useState } from "react";
import { Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { ExcelActions } from "@/components/dashboard/excel/excel-actions";
import { ItemDialog } from "@/components/dashboard/finance/item-dialog";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type FinanceItem } from "@/lib/api";
import { exportFinanceItems, financeItemImport } from "@/lib/excel/specs/finance";
import { bothNames, money, nameOf } from "@/lib/finance/format";
import { useLang, useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

export default function FinanceItemsPage() {
  const t = useT();
  const lang = useLang();
  const confirm = useConfirm();
  const { me } = useMe();
  const canManage = me?.permissions.includes("finance_items.manage") ?? false;
  const { data, error, reload } = useApi(() => api.finance.items.list(), [], { keepPrevious: true });
  const [editing, setEditing] = useState<FinanceItem | "new" | null>(null);

  async function remove(item: FinanceItem) {
    const ok = await confirm({
      title: t("finance.items.deleteTitle", { name: nameOf(lang, item) }),
      description: t("finance.items.deleteBody"),
      confirmLabel: t("common.action.delete"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.finance.items.remove(item.id);
      notifySuccess(t("common.message.deleted"));
    } catch (err) {
      notifyError(err);
    }
    reload();
  }

  const columns: DataTableColumn<FinanceItem>[] = [
    {
      id: "name",
      header: t("common.field.name"),
      primary: true,
      cell: (item) => (
        <div className="flex flex-col leading-tight">
          <span className="font-medium">{nameOf(lang, item)}</span>
          <span className="text-xs text-muted-foreground">{t(`finance.items.${item.kind}`)}</span>
        </div>
      ),
      sortValue: (item) => nameOf(lang, item),
      searchValue: (item) => bothNames(item),
    },
    { id: "price", header: t("finance.items.price"), cell: (item) => <span className="tabular-nums">{money(item.unit_price, item.currency)}</span> },
    { id: "unit", header: t("finance.form.unit"), cell: (item) => item.unit ?? "" },
    { id: "taxable", header: t("finance.form.taxable"), cell: (item) => (item.taxable ? t("access.auditPage.yes") : t("access.auditPage.no")) },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader
          title={t("finance.items.title")}
          description={t("finance.items.description")}
          action={
            <div className="flex flex-wrap gap-2">
              <ExcelActions onExport={exportFinanceItems} importSpec={canManage ? financeItemImport : undefined} onImported={reload} />
              {canManage && (
                <Button onClick={() => setEditing("new")}>
                  <Plus className="size-4" />
                  {t("finance.items.add")}
                </Button>
              )}
            </div>
          }
        />
        {error && <Alert variant="destructive">{error}</Alert>}
        <DataTable
          data={error ? [] : data}
          getRowId={(item) => item.id}
          columns={columns}
          emptyState={{ icon: Package, title: t("finance.items.emptyTitle"), description: t("finance.items.emptyDescription") }}
          rowActions={
            canManage
              ? (item) => (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setEditing(item)}>
                      <Pencil className="size-3.5" />
                      {t("common.action.edit")}
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => remove(item)}>
                      <Trash2 className="size-3.5" />
                      {t("common.action.delete")}
                    </Button>
                  </>
                )
              : undefined
          }
        />
        {editing && <ItemDialog item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      </div>
    </div>
  );
}
