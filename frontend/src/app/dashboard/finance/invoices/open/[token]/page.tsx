"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** Where the QR code on a printed invoice leads: finds the invoice and goes to it. */
export default function OpenInvoicePage() {
  const t = useT();
  const router = useRouter();
  const { token } = useParams<{ token: string }>();
  const { data, error } = useApi(() => api.finance.invoices.open(token), [token]);

  useEffect(() => {
    if (data) router.replace(`/dashboard/finance/invoices/${data.id}`);
  }, [data, router]);

  return <div className="p-4 sm:p-6 lg:p-8">{error ? <Alert variant="destructive">{t("finance.detail.notFound")}</Alert> : <Skeleton className="h-96 w-full rounded-xl" />}</div>;
}
