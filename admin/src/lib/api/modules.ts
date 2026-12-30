import { request } from "./client";

export type Module = {
  id: number;
  name: string;
  code: string;
  description: string | null;
  status: "active" | "inactive";
  plans_count: number;
};

/** `code` is sent only when the module is new. */
export type ModuleInput = { name: string; code?: string; description: string | null; status: Module["status"] };

export const modulesApi = {
  list: () => request<{ data: Module[] }>("/modules"),
  save: (id: number | null, input: ModuleInput) =>
    request<{ data: Module[] }>(id === null ? "/modules" : `/modules/${id}`, {
      method: id === null ? "POST" : "PUT",
      body: JSON.stringify(input),
    }),
};
