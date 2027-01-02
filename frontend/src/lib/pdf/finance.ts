import type { FinanceReport, InvoiceStatus } from "@/lib/api";
import { money, nameOf, shortDate } from "@/lib/finance/format";
import type { Lang, useT } from "@/lib/i18n";
import { escapeHtml as esc, REPORT_FONTS } from "@/lib/pdf/print";
import { savePdf } from "@/lib/pdf/save";

/**
 * The finance report as a PDF: shared as a file on phones, printed by the
 * browser everywhere else (see lib/pdf/save.ts). In the language on screen.
 *
 * Every total comes from the server (Services/Finance/FinanceReport.php).
 */

export type FinancePdfOptions = {
  company: string;
  generatedBy?: string | null;
  /** What the report covers, e.g. "All invoices" or a customer's name. */
  scope: string;
  report: FinanceReport;
  lang: Lang;
  t: ReturnType<typeof useT>;
};

type Column<T> = { header: string; cell: (row: T) => string; num?: boolean };

/** A list with its heading; `total` is the last row, one cell per column. Cells are HTML: escape what people typed. */
function list<T>(title: string, note: string, columns: Column<T>[], rows: T[], empty: string, total?: string[]): string {
  const cls = (c: Column<T>) => (c.num ? ' class="num"' : "");
  const heading = `<h2>${esc(title)}${note ? ` <span class="h2-note">${esc(note)}</span>` : ""}</h2>`;
  if (rows.length === 0) return `<section>${heading}<p class="muted">${esc(empty)}</p></section>`;
  return `<section>${heading}
    <table class="data">
      <thead><tr>${columns.map((c) => `<th${cls(c)}>${esc(c.header)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${columns.map((c) => `<td${cls(c)}>${c.cell(row)}</td>`).join("")}</tr>`).join("")}
      ${total ? `<tr class="total">${total.map((value, i) => `<td${cls(columns[i])}>${esc(value)}</td>`).join("")}</tr>` : ""}</tbody>
    </table>
  </section>`;
}

const STATUS_CLASS: Record<InvoiceStatus, string> = { draft: "", issued: "info", partly_paid: "warn", paid: "good", cancelled: "off" };

const styles = (footer: string, page: string) => `
  @page { size: A4; margin: 14mm 12mm 16mm;
    @bottom-left { content: "${footer}"; font: 8pt "Inter", "Noto Sans Khmer", sans-serif; color: #64748b; }
    @bottom-right { content: "${page} " counter(page) " / " counter(pages); font: 8pt "Inter", "Noto Sans Khmer", sans-serif; color: #64748b; } }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html { font-family: "Inter", "Noto Sans Khmer", "Khmer UI", system-ui, sans-serif; color: #0f172a; font-size: 9pt; line-height: 1.5; }
  body { margin: 0; }
  .muted { color: #64748b; }
  .masthead { display: flex; justify-content: space-between; gap: 24px; padding-top: 14px; border-top: 4px solid #4f46e5; margin-bottom: 18px; }
  .eyebrow { margin: 0; font-size: 9pt; font-weight: 600; color: #4f46e5; }
  h1 { margin: 4px 0 2px; font-size: 20pt; font-weight: 700; line-height: 1.35; }
  .period { margin: 0; font-size: 11pt; color: #334155; }
  .meta { margin: 0; display: grid; gap: 4px; align-content: start; font-size: 8pt; width: 250px; }
  .meta div { display: grid; grid-template-columns: 70px 1fr; gap: 8px; }
  .meta dt { color: #64748b; } .meta dd { margin: 0; font-weight: 500; }
  .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 8px; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 10px; background: #f8fafc; }
  .kpi p { margin: 0; }
  .kpi-label, .kpi-sub { font-size: 7pt; color: #64748b; }
  .kpi-value { padding: 3px 0 2px; font-size: 12pt; font-weight: 700; white-space: nowrap; }
  .kpi.bad .kpi-value { color: #b91c1c; }
  .pair { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; }
  h2 { font-size: 12pt; margin: 20px 0 8px; break-after: avoid; }
  .pair h2 { font-size: 9.5pt; }
  .h2-note { font-size: 8pt; font-weight: 400; color: #64748b; margin-left: 6px; }
  table { border-collapse: collapse; width: 100%; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th { text-align: left; font-size: 7.5pt; font-weight: 600; color: #64748b; padding: 6px 5px; border-bottom: 1.5px solid #cbd5e1; }
  td { padding: 5px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nowrap { white-space: nowrap; }
  .total td { font-weight: 700; border-top: 1.5px solid #94a3b8; border-bottom: none; }
  .tag { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 7.5pt; font-weight: 600; white-space: nowrap; background: #f1f5f9; color: #334155; }
  .tag.info { background: #e0f2fe; color: #075985; } .tag.warn { background: #fef3c7; color: #92400e; } .tag.good { background: #dcfce7; color: #166534; } .tag.bad { background: #fee2e2; color: #991b1b; }
  .late { color: #b91c1c; font-weight: 600; }
`;

const pdfName = ({ report }: FinancePdfOptions) => `Finance report ${report.from} to ${report.to} ${report.currency}`;

/** The whole report as an HTML document. */
export function financePdfHtml(o: FinancePdfOptions): string {
  const { report: r, lang, t } = o;
  const cash = (value: string) => money(value, r.currency);
  const who = (from: Parameters<typeof nameOf>[1]) => esc(nameOf(lang, from));
  const period = `${shortDate(r.from)} – ${shortDate(r.to)}`;
  const tag = (status: InvoiceStatus) => `<span class="tag ${STATUS_CLASS[status]}">${esc(t(`finance.status.${status}`))}</span>`;
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  const made = `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()} ${two(now.getHours())}:${two(now.getMinutes())}`;

  const kpis: [string, string, string, string?][] = [
    [t("finance.overview.invoiced"), r.invoiced, t("finance.overview.invoicedHint")],
    [t("finance.report.vat"), r.vat, t("finance.report.vatHint")],
    [t("finance.overview.received"), r.received, Number(r.withheld) ? t("finance.overview.withheld", { amount: cash(r.withheld) }) : t("finance.overview.receivedHint")],
    [t("finance.overview.outstanding"), r.outstanding, t("finance.overview.outstandingHint")],
    [t("finance.overview.overdue"), r.overdue, t("finance.overview.overdueHint", { n: r.overdue_count }), Number(r.overdue) ? " bad" : ""],
  ];
  const small = (title: string, rows: [string, string][]) =>
    `<div><h2>${esc(title)}</h2><table><tbody>${rows.map(([label, value]) => `<tr><td>${esc(label)}</td><td class="num">${esc(value)}</td></tr>`).join("")}</tbody></table></div>`;

  const footer = `${o.company} · ${t("finance.report.title")} · ${period}`;
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><title>${esc(pdfName(o))}</title>
<meta name="report-footer" content="${esc(footer)}">
<meta name="report-page" content="${esc(t("finance.report.page"))}">
${REPORT_FONTS}
<style>${styles(footer.replace(/["\\<\n]/g, "'"), t("finance.report.page"))}</style></head>
<body>
  <header class="masthead">
    <div>
      <p class="eyebrow">${esc(o.company)}</p>
      <h1>${esc(t("finance.report.title"))}</h1>
      <p class="period">${esc(period)} · ${r.currency}</p>
    </div>
    <dl class="meta">
      <div><dt>${esc(t("finance.report.covers"))}</dt><dd>${esc(o.scope)}</dd></div>
      <div><dt>${esc(t("finance.report.generated"))}</dt><dd>${esc(made)}${o.generatedBy ? ` · ${esc(o.generatedBy)}` : ""}</dd></div>
    </dl>
  </header>
  <div class="kpis">${kpis.map(([label, value, hint, cls = ""]) => `<div class="kpi${cls}"><p class="kpi-label">${esc(label)}</p><p class="kpi-value">${esc(cash(value))}</p><p class="kpi-sub">${esc(hint)}</p></div>`).join("")}</div>
  <div class="pair">
    ${small(t("finance.report.aging"), (["current", "days_30", "days_60", "days_90", "older"] as const).map((key) => [t(`finance.report.${key}`), cash(r.aging[key])]))}
    ${small(t("finance.report.methods"), r.methods.length ? r.methods.map((m) => [t(`finance.method.${m.method}`), cash(m.received)]) : [[t("finance.report.nothing"), ""]])}
    ${small(t("finance.overview.byStatus"), (["draft", "issued", "partly_paid", "paid", "overdue", "cancelled"] as const).map((status) => [t(`finance.status.${status}`), String(r.counts[status])]))}
  </div>
  ${list(
    t("finance.overview.months"),
    t("finance.overview.monthsHint"),
    [
      { header: t("finance.report.month"), cell: (m) => esc(m.month.split("-").reverse().join("/")) },
      { header: t("finance.overview.invoiced"), cell: (m) => cash(m.invoiced), num: true },
      { header: t("finance.overview.received"), cell: (m) => cash(m.received), num: true },
    ],
    r.months,
    "",
  )}
  ${list(
    t("finance.report.byCustomer"),
    "",
    [
      { header: t("finance.word.customer"), cell: (c) => who(c) },
      { header: t("finance.report.invoices"), cell: (c) => String(c.invoices), num: true },
      { header: t("finance.overview.invoiced"), cell: (c) => cash(c.invoiced), num: true },
      { header: t("finance.overview.received"), cell: (c) => cash(c.received), num: true },
      { header: t("finance.overview.outstanding"), cell: (c) => cash(c.outstanding), num: true },
    ],
    r.by_customer,
    t("finance.report.nothing"),
    [t("finance.word.total"), String(r.by_customer.reduce((sum, c) => sum + c.invoices, 0)), cash(r.invoiced), cash(r.received), cash(r.outstanding)],
  )}
  ${
    r.unpaid
      ? list(
          t("finance.report.unpaid"),
          t("finance.report.unpaidNote", { date: shortDate(r.today) }),
          [
            { header: t("finance.word.invoice"), cell: (i) => `<strong class="nowrap">${esc(i.number)}</strong>` },
            { header: t("finance.word.customer"), cell: (i) => who(i.customer) },
            { header: t("finance.word.dueDate"), cell: (i) => shortDate(i.due_date) },
            { header: t("finance.report.daysLate"), cell: (i) => (i.days_late ? `<span class="late">${i.days_late}</span>` : "–"), num: true },
            { header: t("finance.word.total"), cell: (i) => cash(i.total), num: true },
            { header: t("finance.word.balance"), cell: (i) => cash(i.balance), num: true },
          ],
          r.unpaid,
          t("finance.report.noDebt"),
          [t("finance.word.total"), "", "", "", "", cash(r.outstanding)],
        )
      : ""
  }
  ${
    r.invoices
      ? list(
          t("finance.report.invoiceList"),
          t("finance.report.invoiceListNote"),
          [
            { header: t("finance.word.invoice"), cell: (i) => `<strong class="nowrap">${esc(i.number)}</strong>` },
            { header: t("finance.word.customer"), cell: (i) => who(i.customer) },
            { header: t("finance.word.issueDate"), cell: (i) => shortDate(i.issue_date) },
            { header: t("common.field.status"), cell: (i) => `${i.paid_before_cancelling ? `${tag(i.paid_before_cancelling)} ` : ""}${tag(i.status)}${i.is_overdue ? ` <span class="tag bad">${esc(t("finance.status.overdue"))}</span>` : ""}` },
            { header: "VAT", cell: (i) => cash(i.vat_amount), num: true },
            { header: t("finance.word.total"), cell: (i) => cash(i.total), num: true },
          ],
          r.invoices,
          t("finance.report.nothing"),
          [t("finance.word.total"), "", "", "", cash(r.vat), cash(r.invoiced)],
        )
      : ""
  }
  ${
    r.payments
      ? list(
          t("finance.report.paymentList"),
          "",
          [
            { header: t("finance.word.paidOn"), cell: (p) => shortDate(p.paid_on) },
            { header: t("finance.word.invoice"), cell: (p) => `<strong class="nowrap">${esc(p.number)}</strong>` },
            { header: t("finance.word.customer"), cell: (p) => who(p.customer) },
            { header: t("finance.word.method"), cell: (p) => `${esc(t(`finance.method.${p.method}`))}${p.reverses_id ? ` <span class="tag">${esc(t("finance.detail.reversalBadge"))}</span>` : ""}${p.reference ? `<br><span class="muted">${esc(p.reference)}</span>` : ""}` },
            { header: t("common.field.amount"), cell: (p) => cash(p.applied_amount), num: true },
          ],
          r.payments,
          t("finance.report.nothing"),
          [t("finance.word.total"), "", "", "", cash(r.received)],
        )
      : ""
  }
</body></html>`;
}

/** Hands the report over: share sheet on phones, print window elsewhere. */
export function saveFinancePdf(o: FinancePdfOptions): Promise<void> {
  return savePdf(financePdfHtml(o), pdfName(o));
}
