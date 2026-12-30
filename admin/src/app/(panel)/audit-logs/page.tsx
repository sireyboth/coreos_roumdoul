import type { Metadata } from "next";
import { AuditLogList } from "@/features/audit-logs/audit-log-list";

export const metadata: Metadata = { title: "Audit logs" };

export default function AuditLogsPage() {
  return <AuditLogList />;
}
