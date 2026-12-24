import { withBusy } from "@/lib/busy";
import { canShareType, saveBlob, type SaveOptions } from "@/lib/export/download";
import { htmlToPdf } from "@/lib/pdf/file";
import { printHtmlDocument } from "@/lib/pdf/print";

/**
 * Hands over a report as a PDF:
 *   phone or tablet that can share PDFs → makes the file and opens the share sheet
 *   anything else                       → the print window, where "Save as PDF" makes the file
 */
export async function savePdf(html: string, name: string, { landscape = false, ...options }: SaveOptions & { landscape?: boolean } = {}): Promise<void> {
  if (canShareType("pdf")) {
    let file: Blob | null = null;
    try {
      file = await withBusy(() => htmlToPdf(html, landscape));
    } catch (err) {
      // Too many pages or too little memory: the print window still gives them the PDF.
      console.error(err);
    }
    if (file) {
      // Characters a file name can't hold (a pay group may be called "Office / HQ").
      saveBlob(file, `${name.replace(/[\\/:*?"<>|]+/g, "-")}.pdf`, options);
      return;
    }
  }
  await printHtmlDocument(html);
}
