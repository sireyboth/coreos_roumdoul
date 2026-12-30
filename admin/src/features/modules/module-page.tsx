"use client";

import { useCallback, useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type Module } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { ModuleForm } from "./module-form";

export function ModulePage() {
  const t = useT();
  const canManage = useCan(PERMISSIONS.modulesManage);
  const load = useCallback(() => api.modules.list(), []);
  const { data, error, setData } = useLoad(load);
  /** undefined = no form open; null = a new module. */
  const [editing, setEditing] = useState<Module | null | undefined>(undefined);

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("modules.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("modules.intro")}</p>
        </div>
        {canManage && <Button onClick={() => setEditing(null)}>{t("modules.add")}</Button>}
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : (
        <>
          {editing !== undefined && (
            <ModuleForm
              key={editing?.id ?? "new"}
              editing={editing}
              onSaved={(saved) => {
                setData(saved);
                setEditing(undefined);
              }}
              onCancel={() => setEditing(undefined)}
            />
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("modules.name")}</TableHead>
                <TableHead>{t("modules.code")}</TableHead>
                <TableHead>{t("modules.plans")}</TableHead>
                <TableHead>{t("modules.status")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((module) => (
                <TableRow key={module.id}>
                  <TableCell>
                    <p className="font-medium">{module.name}</p>
                    {module.description && <p className="text-xs text-muted-foreground">{module.description}</p>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{module.code}</TableCell>
                  <TableCell className="tabular-nums">{module.plans_count}</TableCell>
                  <TableCell>
                    <Badge>{t(`modules.${module.status}`)}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {canManage && (
                      <Button variant="ghost" size="sm" onClick={() => setEditing(module)}>
                        {t("common.edit")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
}
