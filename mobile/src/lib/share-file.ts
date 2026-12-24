// Web preview: Excel downloads, and a PDF opens the browser's print window ("Save as PDF").
// The phone build uses share-file.native.ts.

export async function sharePdf(html: string, _name: string): Promise<void> {
  // The page's <title> is already the file's name. A hidden frame prints only the report, not the app.
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
  frame.srcdoc = html;
  document.body.appendChild(frame);
  await loaded;
  const page = frame.contentWindow;
  if (!page) throw new Error('The print frame did not open.');
  page.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 100), { once: true });
  page.focus();
  page.print();
}

export async function shareExcel(bytes: Uint8Array, name: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
