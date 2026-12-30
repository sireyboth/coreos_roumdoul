import type { Metadata } from "next";
import { SubscriptionEditor } from "@/features/subscriptions/subscription-editor";

export const metadata: Metadata = { title: "Subscription" };

export default async function SubscriptionPage({ params }: PageProps<"/subscriptions/[companyId]">) {
  const { companyId } = await params;
  return <SubscriptionEditor companyId={Number(companyId)} />;
}
