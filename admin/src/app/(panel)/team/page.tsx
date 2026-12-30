import type { Metadata } from "next";
import { TeamPage } from "@/features/team/team-page";

export const metadata: Metadata = { title: "Team" };

export default function TeamRoutePage() {
  return <TeamPage />;
}
