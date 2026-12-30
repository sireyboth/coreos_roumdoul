import type { Metadata } from "next";
import { PlanEditor } from "@/features/plans/plan-editor";

export const metadata: Metadata = { title: "Plan" };

export default async function PlanPage({ params }: PageProps<"/plans/[id]">) {
  const { id } = await params;
  return <PlanEditor id={Number(id)} />;
}
