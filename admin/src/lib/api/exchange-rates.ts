import { request } from "./client";

/** month is "YYYY-MM"; rate is riel per US dollar. */
export type ExchangeRate = { id: number; month: string; rate: string };

export const exchangeRatesApi = {
  list: () => request<{ data: ExchangeRate[] }>("/exchange-rates"),
  save: (id: number | null, input: Omit<ExchangeRate, "id">) =>
    request<{ data: ExchangeRate[] }>(id === null ? "/exchange-rates" : `/exchange-rates/${id}`, {
      method: id === null ? "POST" : "PUT",
      body: JSON.stringify(input),
    }),
  remove: (id: number) => request<{ data: ExchangeRate[] }>(`/exchange-rates/${id}`, { method: "DELETE" }),
};
