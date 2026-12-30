import type { Metadata } from "next";
import { ExchangeRatePage } from "@/features/exchange-rates/exchange-rate-page";

export const metadata: Metadata = { title: "Exchange rates" };

export default function ExchangeRatesPage() {
  return <ExchangeRatePage />;
}
