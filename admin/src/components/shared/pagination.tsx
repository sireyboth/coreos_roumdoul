"use client";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

export function Pagination({ page, lastPage, onChange }: { page: number; lastPage: number; onChange: (page: number) => void }) {
  const t = useT();
  if (lastPage <= 1) return null;

  return (
    <div className="flex items-center justify-end gap-3">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {t("common.previous")}
      </Button>
      <span className="text-sm tabular-nums">
        {page} / {lastPage}
      </span>
      <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => onChange(page + 1)}>
        {t("common.next")}
      </Button>
    </div>
  );
}
