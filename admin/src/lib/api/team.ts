import { request } from "./client";

export type TeamMember = {
  id: number;
  name: string;
  email: string;
  status: "active" | "disabled";
  role_ids: number[];
  last_login_at: string | null;
  is_you: boolean;
  can_edit: boolean;
};

export type TeamRole = {
  id: number;
  name: string;
  description: string | null;
  /** ["*"] = everything. */
  permissions: string[];
  can_edit: boolean;
  can_assign: boolean;
};

export type Team = { members: TeamMember[]; roles: TeamRole[]; grantable: string[] };

export type TeamMemberInput = Pick<TeamMember, "name" | "email" | "status" | "role_ids"> & { password?: string; current_password?: string };
export type TeamRoleInput = Pick<TeamRole, "name" | "description" | "permissions">;

const send = (path: string, id: number | null, input: object) =>
  request<Team>(id === null ? path : `${path}/${id}`, { method: id === null ? "POST" : "PUT", body: JSON.stringify(input) });

export const teamApi = {
  get: () => request<Team>("/team"),
  saveMember: (id: number | null, input: TeamMemberInput) => send("/team/members", id, input),
  saveRole: (id: number | null, input: TeamRoleInput) => send("/team/roles", id, input),
};
