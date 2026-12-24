// Writes a small Excel file (.xlsx) by hand: one sheet, a few cell styles, nothing else.
// An .xlsx is a zip of XML files, so only a zip library is needed. The web app uses ExcelJS,
// which is far too big to put on a phone for one table.
import { strToU8, zipSync } from 'fflate';

export type Cell =
  | null
  | string
  | number
  /** "2026-12-21", kept as a real Excel date so it sorts and filters. */
  | { date: string }
  /** Minutes, kept as a real Excel duration ("8:30") so it can be added up. */
  | { minutes: number };

export type Sheet = {
  name: string;
  title: string;
  /** Lines under the title: [label, value]. */
  info: [string, string][];
  headers: string[];
  rows: Cell[][];
  /** The last row, in bold. */
  totals: Cell[];
  /** One per column, in characters. */
  widths: number[];
};

// Positions in the <cellXfs> list of STYLES below.
const PLAIN = { text: 0, date: 1, time: 2 };
const BOLD = { text: 3, date: 1, time: 4 };
const HEADER = 5;
const TITLE = 6;

const STYLES = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="[h]:mm"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF6B4226"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="7"><xf/><xf numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="165" applyNumberFormat="1"/><xf fontId="1" applyFont="1"/><xf numFmtId="165" fontId="1" applyNumberFormat="1" applyFont="1"/><xf fontId="2" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="3" applyFont="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// Control characters aren't allowed in XML: one in a schedule's name would make Excel refuse the file.
const esc = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 0 → "A". The tables here never pass column Z. */
const letter = (column: number) => String.fromCharCode(65 + column);

/** Excel counts dates as days since 30 December 1899. */
const serial = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / 86_400_000 + 25_569;

function cellXml(cell: Cell, at: string, style: typeof PLAIN): string {
  if (cell === null || cell === '') return '';
  // Text is written as text, never as a formula, whatever it starts with.
  if (typeof cell === 'string') return `<c r="${at}" s="${style.text}" t="inlineStr"><is><t xml:space="preserve">${esc(cell)}</t></is></c>`;
  if (typeof cell === 'number') return `<c r="${at}" s="${style.text}"><v>${cell}</v></c>`;
  if ('date' in cell) return `<c r="${at}" s="${style.date}"><v>${serial(cell.date)}</v></c>`;
  return `<c r="${at}" s="${style.time}"><v>${cell.minutes / 1440}</v></c>`;
}

const only = (text: number) => ({ text, date: text, time: text });

export function buildXlsx(sheet: Sheet): Uint8Array {
  const lines: { cells: Cell[]; style: typeof PLAIN }[] = [
    { cells: [sheet.title], style: only(TITLE) },
    ...sheet.info.map(([label, value]) => ({ cells: [label, value], style: PLAIN })),
    { cells: [], style: PLAIN },
    { cells: sheet.headers, style: only(HEADER) },
    ...sheet.rows.map((cells) => ({ cells, style: PLAIN })),
    { cells: sheet.totals, style: BOLD },
  ];
  const headerRow = sheet.info.length + 3;
  const rows = lines.map(({ cells, style }, i) => `<row r="${i + 1}">${cells.map((cell, c) => cellXml(cell, `${letter(c)}${i + 1}`, style)).join('')}</row>`).join('');
  const columns = sheet.widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('');

  const files: Record<string, string> = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    // Excel allows 31 characters in a sheet's name.
    'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets><sheet name="${esc(sheet.name.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES,
    // The header row stays in view while scrolling.
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns}</cols><sheetData>${rows}</sheetData></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, xml]) => [path, strToU8(XML + xml)])));
}
