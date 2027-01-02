import { paginate, PAGE_MM, type PdfPage } from "@/lib/pdf/paginate";

/**
 * Makes a real PDF file from a report's HTML, so a phone can share it.
 *
 * Printing (print.ts) gives a sharper PDF with selectable text, but the browser
 * keeps that file to itself. Here the browser draws each page and the PDF holds
 * those pictures: Khmer is shaped by the browser, but the text can't be selected.
 */

/** Longer reports take too long, and too much memory, to draw on a phone. */
const MAX_PAGES = 100;
// Pixels per CSS pixel: about 190 dpi, and well under iPhone's limit for one canvas.
const SCALE = 2;
const JPEG_QUALITY = 0.85;

export class PdfTooLongError extends Error {}

export async function htmlToPdf(html: string, landscape: boolean): Promise<Blob> {
  const { default: html2canvas } = await import("html2canvas-pro");
  const frame = await openFrame(html);

  try {
    const doc = frame.contentDocument!;
    const footer = doc.querySelector<HTMLMetaElement>('meta[name="report-footer"]')?.content ?? "";
    // A report in Khmer brings its own word for "Page".
    const pageWord = doc.querySelector<HTMLMetaElement>('meta[name="report-page"]')?.content;
    const pages = paginate(doc, landscape);
    if (pages.length > MAX_PAGES) throw new PdfTooLongError(`${pages.length} pages`);

    const images: PdfImage[] = [];
    for (const [i, page] of pages.entries()) {
      const sheet = pageSheet(doc, page, footer, pageWord ? `${pageWord} ${i + 1} / ${pages.length}` : `Page ${i + 1} of ${pages.length}`);
      doc.body.replaceChildren(sheet);
      // Made in the report's own document, which is where its fonts are loaded.
      // html2canvas doesn't size a canvas it is given.
      const canvas = doc.createElement("canvas");
      const box = sheet.getBoundingClientRect();
      canvas.width = Math.round(box.width * SCALE);
      canvas.height = Math.round(box.height * SCALE);
      await html2canvas(sheet, {
        canvas,
        scale: SCALE,
        backgroundColor: "#ffffff",
        logging: false,
      });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
      if (!blob) throw new Error("The browser could not draw a report page.");
      images.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height, landscape: page.landscape });
      // Frees the picture now: phones run out of canvas memory before the garbage collector runs.
      canvas.width = canvas.height = 0;
    }
    return writePdf(images);
  } finally {
    frame.remove();
  }
}

/** The report in an off-screen frame, with its fonts loaded. */
async function openFrame(html: string): Promise<HTMLIFrameElement> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1200px;height:1200px;border:0;pointer-events:none";
  const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  frame.srcdoc = html;
  document.body.appendChild(frame);
  // Slow fonts must not hold the export up for ever; the system's Khmer font steps in.
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  await Promise.race([loaded, wait(6000)]);
  await Promise.race([frame.contentDocument!.fonts.ready, wait(3000)]);
  return frame;
}

/** One page as it should be drawn: margins, content and the footer line. */
function pageSheet(doc: Document, page: PdfPage, footer: string, number: string): HTMLElement {
  const size = PAGE_MM[page.landscape ? "landscape" : "portrait"];
  const sheet = doc.createElement("div");
  // min-height: a block too tall for any page makes a taller sheet, which writePdf shrinks to fit.
  sheet.style.cssText = `position:relative;width:${size.width}mm;min-height:${size.height}mm;padding:${PAGE_MM.top}mm ${PAGE_MM.side}mm ${PAGE_MM.bottom}mm;background:#fff`;
  const line = doc.createElement("div");
  line.style.cssText = `position:absolute;left:${PAGE_MM.side}mm;right:${PAGE_MM.side}mm;bottom:6mm;display:flex;justify-content:space-between;font-size:7.5pt;color:#64748b`;
  for (const text of [footer, number]) {
    const span = doc.createElement("span");
    span.textContent = text;
    line.append(span);
  }
  sheet.append(page.content, line);
  return sheet;
}

type PdfImage = { jpeg: Uint8Array; width: number; height: number; landscape: boolean };

/** The smallest valid PDF: one full-page JPEG per page. PDF units are points, 72 to the inch. */
function writePdf(images: PdfImage[]): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, dictionary: string, stream?: string | Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${dictionary}\n`);
    if (stream !== undefined) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
  };

  // Objects 1 and 2 are the catalogue and page list; each page then takes three.
  const pageId = (i: number) => 3 + i * 3;
  write("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`);
  images.forEach((image, i) => {
    const size = PAGE_MM[image.landscape ? "landscape" : "portrait"];
    const [w, h] = [size.width, size.height].map((mm) => (mm / 25.4) * 72);
    const fit = Math.min(w / image.width, h / image.height);
    const [iw, ih] = [image.width * fit, image.height * fit];
    const draw = `q ${iw.toFixed(2)} 0 0 ${ih.toFixed(2)} ${((w - iw) / 2).toFixed(2)} ${(h - ih).toFixed(2)} cm /Im0 Do Q`;
    const id = pageId(i);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    object(id + 1, `<< /Length ${draw.length} >>`, draw);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>`,
      image.jpeg,
    );
  });

  const xref = length;
  const count = pageId(images.length);
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) write(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
