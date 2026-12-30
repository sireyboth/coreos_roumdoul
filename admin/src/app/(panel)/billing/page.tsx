import type { Metadata } from "next";
import { BillingPage } from "@/features/billing/billing-page";

export const metadata: Metadata = { title: "Billing" };

export default function BillingRoutePage() {
  return <BillingPage />;
}
