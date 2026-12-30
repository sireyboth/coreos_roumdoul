import { request } from "./client";

export type Admin = { id: number; name: string; email: string; permissions: string[] };

export const authApi = {
  login: (email: string, password: string) =>
    request<{ token: string; admin: Admin }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request<Admin>("/auth/me"),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
};
