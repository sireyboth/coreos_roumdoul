import type { Metadata } from "next";
import { AssistantDashboard } from "@/features/dashboard/assistant-dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function HomePage() {
  return <AssistantDashboard />;
}
