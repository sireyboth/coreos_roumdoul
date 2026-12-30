"use client";

import { createContext, useContext } from "react";
import type { Admin } from "@/lib/api";
import { can, type Permission } from "@/lib/permissions";

/** The signed-in admin, provided by the session gate. */
export const AdminContext = createContext<Admin | null>(null);

/** Whether to show a control. The API checks the same thing on every request. */
export function useCan(permission: Permission): boolean {
  const admin = useContext(AdminContext);
  return admin !== null && can(admin, permission);
}
