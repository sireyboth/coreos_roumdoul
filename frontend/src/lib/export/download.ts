/**
 * How every export leaves the app. One function, saveBlob(), decides:
 *
 *   phone or tablet that can share this file → the "Your file is ready" sheet (ShareSheet)
 *   anything else                            → the browser's normal download
 *
 * `downloadOnly: true` skips the sheet: the employee list (national IDs, passports) and
 * import files. Payroll and bank files can be shared (they go to the accountant or bank),
 * but pass `salary: true` so the sheet warns before they are sent.
 */

export type SaveOptions = {
  /** Never offer to share: private files, and files only the person exporting needs. */
  downloadOnly?: boolean;
  /** Holds pay or bank details: the sheet says to check who it is sent to. */
  salary?: boolean;
};

// The file waiting in the share sheet. Kept outside React because exports are
// plain functions (lib/excel, lib/export) with no component to pass it through.
export type ReadyFile = { file: File; salary: boolean };
let readyFile: ReadyFile | null = null;
const listeners = new Set<() => void>();

function setReadyFile(ready: ReadyFile | null) {
  readyFile = ready;
  listeners.forEach((listener) => listener());
}

/** For useSyncExternalStore in ShareSheet. */
export const readyFileStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      // The sheet has left the screen (signed out, scan page): don't reopen an old file later.
      if (listeners.size === 0) readyFile = null;
    };
  },
  get: () => readyFile,
  clear: () => setReadyFile(null),
};

/** Whether an export is waiting in the share sheet rather than already downloaded. */
export const isFileReadyToShare = () => readyFile !== null;

// The type decides whether a browser allows sharing, and which apps it lists.
const TYPES: Record<string, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  pdf: "application/pdf",
  png: "image/png",
};

function canShareFile(file: File): boolean {
  // "coarse" = a finger is the main pointer: phones and tablets, not touch-screen laptops.
  if (!window.matchMedia("(pointer: coarse)").matches) return false;
  // Browsers differ by file type, so ask about this exact file. Missing without HTTPS.
  return typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] });
}

/** Whether this device would get the share sheet for a file type. For exports that must choose how to make the file. */
export function canShareType(extension: string): boolean {
  return listeners.size > 0 && canShareFile(new File(["x"], `test.${extension}`, { type: TYPES[extension] }));
}

/** Hands over a finished file: the share sheet on phones that can share it, else a download. */
export function saveBlob(blob: Blob, filename: string, { downloadOnly = false, salary = false }: SaveOptions = {}) {
  // No listener = no ShareSheet on this page to show it.
  if (!downloadOnly && listeners.size > 0) {
    const extension = filename.split(".").pop()?.toLowerCase() ?? "";
    const file = new File([blob], filename, { type: TYPES[extension] ?? blob.type });
    if (canShareFile(file)) {
      setReadyFile({ file, salary });
      return;
    }
  }
  downloadBlob(blob, filename);
}

/** Hands a file to the browser's download bar, as if the user had clicked a download link. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked on the next tick so the download has already picked the file up.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Opens a file in a new tab for the browser's own viewer to render (e.g. a
 * PDF opens in Chrome/Safari's built-in preview) instead of saving it —
 * same blob, no `download` attribute. The tab holds its own reference to the
 * object URL, so it's safe to revoke shortly after opening rather than
 * leaking it for the rest of the session.
 */
export function viewBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
