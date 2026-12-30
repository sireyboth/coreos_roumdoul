import { SessionGate } from "@/features/auth/session-gate";

// Every signed-in page: one login check and one layout.
export default function PanelLayout({ children }: LayoutProps<"/">) {
  return <SessionGate>{children}</SessionGate>;
}
