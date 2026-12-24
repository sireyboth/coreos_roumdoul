"use client";

import { useState, useSyncExternalStore } from "react";
import { Download, FileImage, FileSpreadsheet, FileText, Share, TriangleAlert, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PHONE_SHEET, SheetHandle } from "@/components/dashboard/shared/phone-sheet";
import { useLastPresent } from "@/hooks/use-last-present";
import { downloadBlob, readyFileStore } from "@/lib/export/download";
import { useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";

/** The file's icon and the name people know its type by. */
function fileKind(filename: string): { icon: LucideIcon; label: string } {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "xlsx") return { icon: FileSpreadsheet, label: "Excel" };
  if (extension === "csv") return { icon: FileSpreadsheet, label: "CSV" };
  if (extension === "png") return { icon: FileImage, label: "PNG" };
  return { icon: FileText, label: extension.toUpperCase() };
}

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function ActionTile({ icon: Icon, label, hint, disabled, onClick }: { icon: LucideIcon; label: string; hint: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-w-0 flex-col gap-3.5 rounded-[20px] bg-ink/5 p-4 text-left transition-transform outline-none focus-visible:ring-3 focus-visible:ring-brand/50 active:scale-[0.98] disabled:opacity-60"
    >
      <span className="flex size-11 items-center justify-center rounded-[14px] bg-brand/10 text-brand">
        <Icon className="size-5.5" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-base font-semibold text-ink">{label}</span>
        <span className="text-[13px] leading-snug text-ink-muted">{hint}</span>
      </span>
    </button>
  );
}

/**
 * "Your file is ready": Share or Download, after an export on a phone or tablet.
 * Mounted once in the dashboard layout; saveBlob() (lib/export/download.ts) opens it.
 *
 * It asks instead of sharing straight away because browsers only allow sharing
 * right after a tap, and building a big export can take too long after the first one.
 */
export function ShareSheet() {
  const t = useT();
  const ready = useSyncExternalStore(readyFileStore.subscribe, readyFileStore.get, () => null);
  const file = ready?.file ?? null;
  // Keeps the name on screen while the sheet slides away.
  const { shown: last } = useLastPresent(ready);
  const shown = last?.file;
  const [sharing, setSharing] = useState(false);

  async function share() {
    if (!file) return;
    setSharing(true);
    try {
      await navigator.share({ files: [file] });
      readyFileStore.clear();
    } catch (err) {
      // Closed the phone's menu without picking an app: stay here, Download is still one tap away.
      if (err instanceof DOMException && err.name === "AbortError") return;
      console.error(err);
      notifyError(new Error(t("common.shareSheet.failedHint")), t("common.shareSheet.failed"));
    } finally {
      setSharing(false);
    }
  }

  function download() {
    if (!file) return;
    downloadBlob(file, file.name);
    readyFileStore.clear();
    notifySuccess(t("common.shareSheet.downloaded"), file.name);
  }

  const kind = fileKind(shown?.name ?? "");

  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && readyFileStore.clear()}>
      <DialogContent className={cn("flex flex-col gap-0 bg-surface p-0 text-ink sm:max-w-md sm:rounded-[26px]", PHONE_SHEET)}>
        <SheetHandle />
        <div className="flex flex-col gap-4 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <DialogTitle className="pr-8 text-lg font-semibold text-ink">{t("common.shareSheet.title")}</DialogTitle>

          {shown && (
            <div className="flex items-center gap-3 rounded-[18px] border border-surface-border p-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success">
                <kind.icon className="size-5.5" />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[15px] font-semibold wrap-anywhere">{shown.name}</span>
                <DialogDescription className="text-[13px] text-ink-muted">
                  {kind.label} · {fileSize(shown.size)}
                </DialogDescription>
              </div>
            </div>
          )}

          {last?.salary && (
            <p className="flex items-start gap-2.5 rounded-[14px] bg-amber-500/10 px-3.5 py-3 text-[13px] leading-snug text-ink ring-1 ring-amber-500/20">
              <TriangleAlert className="mt-px size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              {t("common.shareSheet.salaryWarning")}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <ActionTile icon={Share} label={t("common.shareSheet.share")} hint={t("common.shareSheet.shareHint")} disabled={sharing} onClick={share} />
            <ActionTile icon={Download} label={t("common.action.download")} hint={t("common.shareSheet.downloadHint")} disabled={sharing} onClick={download} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
