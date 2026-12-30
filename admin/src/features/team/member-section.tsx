"use client";

import { useState } from "react";
import { useCan } from "@/components/shared/admin-context";
import { formatDateTime } from "@/components/shared/format-date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Team, TeamMember } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { MemberForm } from "./member-form";

export function MemberSection({ team, onSaved }: { team: Team; onSaved: (team: Team) => void }) {
  const t = useT();
  const lang = useLang();
  const canManage = useCan(PERMISSIONS.teamManage);
  // undefined = closed, null = someone new.
  const [editing, setEditing] = useState<TeamMember | null | undefined>(undefined);
  const roleNames = (ids: number[]) =>
    team.roles
      .filter((role) => ids.includes(role.id))
      .map((role) => role.name)
      .join(", ");

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("team.members")}</h2>
        {canManage && <Button onClick={() => setEditing(null)}>{t("team.addMember")}</Button>}
      </div>

      {editing !== undefined && (
        <MemberForm
          key={editing?.id ?? "new"}
          member={editing}
          roles={team.roles}
          onSaved={(saved) => {
            onSaved(saved);
            setEditing(undefined);
          }}
          onCancel={() => setEditing(undefined)}
        />
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("team.name")}</TableHead>
            <TableHead>{t("team.roles")}</TableHead>
            <TableHead>{t("team.status")}</TableHead>
            <TableHead>{t("team.lastLogin")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {team.members.map((member) => (
            <TableRow key={member.id}>
              <TableCell>
                <span className="font-medium">{member.name}</span>
                {member.is_you && <span className="ml-2 text-xs text-primary">({t("team.you")})</span>}
                <span className="block text-xs text-muted-foreground">{member.email}</span>
              </TableCell>
              <TableCell className="whitespace-normal">{roleNames(member.role_ids) || "—"}</TableCell>
              <TableCell>
                <Badge variant={member.status === "active" ? "success" : "outline"}>{t(`team.${member.status}`)}</Badge>
              </TableCell>
              <TableCell>{formatDateTime(member.last_login_at, lang)}</TableCell>
              <TableCell className="text-right">
                {canManage && member.can_edit && (
                  <Button variant="ghost" size="sm" onClick={() => setEditing(member)}>
                    {t("common.edit")}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
