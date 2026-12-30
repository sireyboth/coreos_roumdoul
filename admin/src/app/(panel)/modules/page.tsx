import type { Metadata } from "next";
import { ModulePage } from "@/features/modules/module-page";

export const metadata: Metadata = { title: "Modules" };

export default function ModulesRoutePage() {
  return <ModulePage />;
}
