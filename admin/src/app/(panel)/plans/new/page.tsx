import type { Metadata } from "next";
import { PlanEditor } from "@/features/plans/plan-editor";

export const metadata: Metadata = { title: "New plan" };

export default function NewPlanPage() {
  return <PlanEditor id={null} />;
}
