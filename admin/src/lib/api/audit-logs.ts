import { request, type Paginated } from "./client";

export type AuditLog = {
  id: number;
  at: string | null;
  event: string;
  company: { id: number; name: string } | null;
  actor: string | null;
  actor_is_platform: boolean;
  subject: string | null;
  subject_type: string | null;
};

export type AuditLogDetail = AuditLog & {
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  request_id: string | null;
  ip_address: string | null;
};

export const auditLogsApi = {
  list: ({ event, company, page }: { event: string; company: string; page: number }) => {
    const query = new URLSearchParams({ page: String(page) });
    if (event) query.set("event", event);
    if (company) query.set("company", company);
    return request<Paginated<AuditLog>>(`/audit-logs?${query}`);
  },
  get: (id: number) => request<AuditLogDetail>(`/audit-logs/${id}`),
};
