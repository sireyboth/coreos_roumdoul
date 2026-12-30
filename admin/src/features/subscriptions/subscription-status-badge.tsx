"use client";

import { Badge } from "@/components/ui/badge";
import type { SubscriptionStatus } from "@/lib/api";
import { useT } from "@/lib/i18n";

const VARIANTS = { trialing: "info", active: "success", past_due: "warning", cancelled: "destructive" } as const;

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  const t = useT();
  return <Badge variant={VARIANTS[status]}>{t(`subscriptions.${status}`)}</Badge>;
}
