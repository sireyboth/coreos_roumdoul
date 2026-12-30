import type { Metadata } from "next";
import { TaxRatePage } from "@/features/tax-rates/tax-rate-page";

export const metadata: Metadata = { title: "Tax rates" };

export default function TaxRatesPage() {
  return <TaxRatePage />;
}
