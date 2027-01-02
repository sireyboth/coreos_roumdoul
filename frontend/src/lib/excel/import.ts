import { ACCOUNT_BLOCKED_CODES, ApiError } from "@/lib/api";
import { headerKey, type SheetRow, type TemplateColumn } from "@/lib/excel";
import { translateNow, type TKey } from "@/lib/i18n";

/**
 * The shared rules behind every "Import from Excel": what a column holds, how
 * a cell is read and checked, and how a module saves one row.
 *
 * Each row is saved through the module's normal API call — the same one the
 * page's own form uses — so plan limits, permissions, branch access and every
 * server-side check apply exactly as if the row had been typed in by hand.
 */

export type FieldType = "text" | "integer" | "number" | "date" | "time" | "boolean" | "email";

export type ImportField = {
  key: string;
  header: string;
  type?: FieldType;
  required?: boolean;
  /** Accepted values. Matched against the label, the value or an alias, ignoring case and punctuation. */
  options?: { value: string; label: string; aliases?: string[] }[];
  /** What to type — shown on the template's header and Instructions sheet. */
  hint: string;
  example?: string;
  /** Other headers that mean the same column (e.g. the export's wording). */
  aliases?: string[];
  /** An extra format check, run while reviewing: returns the problem, or null when fine. */
  validate?: (text: string) => string | null;
  /** With `groupBy`: belongs to the whole record, so one of its rows is enough. Two rows may not disagree. */
  shared?: boolean;
};

export type RowValue = string | number | boolean;

/** One parsed row. Blank cells are absent — "leave this as it is", never "clear it". */
export class Row {
  constructor(private readonly values: Record<string, RowValue>) {}

  has(key: string): boolean {
    return key in this.values;
  }

  text(key: string): string | undefined {
    const value = this.values[key];
    return value === undefined ? undefined : String(value);
  }

  number(key: string): number | undefined {
    const value = this.values[key];
    return typeof value === "number" ? value : undefined;
  }

  flag(key: string): boolean | undefined {
    const value = this.values[key];
    return typeof value === "boolean" ? value : undefined;
  }

  /** This row with the values its record's other rows filled in. */
  with(shared: Record<string, RowValue>): Row {
    return new Row({ ...this.values, ...shared });
  }

  raw(key: string): RowValue | undefined {
    return this.values[key];
  }

  /** Only the keys that were filled in, for a "change just these" update. */
  pick<K extends string>(...keys: K[]): Partial<Record<K, RowValue>> {
    const out: Partial<Record<K, RowValue>> = {};
    for (const key of keys) if (key in this.values) out[key] = this.values[key];
    return out;
  }
}

export type SaveResult = "created" | "updated" | "skipped";

/** A tick box before importing. Label and description are dictionary keys (app.excelSpecs.settings). */
export type ImportSetting = { key: string; label: TKey; description?: TKey; default: boolean };

export type ImportSpec<Ctx> = {
  /** e.g. { one: "employee", many: "employees" } */
  noun: { one: string; many: string };
  templateFile: string;
  fields: ImportField[];
  /**
   * How a row that already exists is recognised, in plain words: a dictionary key
   * (app.excelSpecs.matching). Shown in the person's language on screen; the
   * template file always gets the English.
   */
  matching: TKey;
  /** Values for {placeholders} in the matching sentence. */
  matchingVars?: Record<string, string | number>;
  /** Extra lines for the template's Instructions sheet. */
  notes?: string[] | ((ctx: Ctx) => string[]);
  /** Filled-in rows for an Example sheet in the template, when one is clearer than words. By field key. */
  examples?: Record<string, string | number>[];
  /** A field key: rows with the same value are one record (an invoice and its products), saved together or not at all. */
  groupBy?: string;
  /** Tick boxes shown before importing, passed to save(). */
  settings?: ImportSetting[];
  /** Everything save() needs to look names up (branches, shifts…). Loaded fresh for each run. */
  load: () => Promise<Ctx>;
  /** Dropdown values for the template, from the company's own data. */
  choices?: (ctx: Ctx) => Partial<Record<string, string[]>>;
  /** `rows` is every row of the record: just the one, unless the spec has `groupBy`. */
  save: (row: Row, ctx: Ctx, settings: Record<string, boolean>, rows: Row[]) => Promise<SaveResult>;
};

/** A row-level problem the spec found itself (e.g. an unknown branch name). */
export class RowError extends Error {}

// ───────────────────────────── Parsing ─────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");

function parseDate(text: string): string | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(text);
  if (!m) m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text);
  if (!m) return null;

  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  // Rejects 2026-02-31 and the like, which Date would quietly roll over.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

function parseTime(text: string): string | null {
  // An Excel time that came through as a fraction of a day (0.5 = 12:00).
  if (/^0?\.\d+$/.test(text)) {
    const minutes = Math.round(Number(text) * 24 * 60);
    return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
  }

  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?$/i.exec(text);
  if (!m) return null;

  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const meridiem = m[3]?.toLowerCase();
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem === "pm" ? 12 : 0);
  }
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

const YES = ["yes", "y", "true", "1", "on", "active"];
const NO = ["no", "n", "false", "0", "off", "inactive"];

// "On-leave", "on_leave" and "ON LEAVE" all mean On leave.
const squash = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * The option a cell means: its label, value or one of its aliases, ignoring
 * case, spaces and punctuation. Failing that, a clear start of one
 * ("Terminate", "Susp") — but only when it fits a single option, so nothing
 * is guessed.
 */
function matchOption<O extends { value: string; label: string; aliases?: string[] }>(options: O[], text: string): O | undefined {
  const wanted = squash(text);
  if (!wanted) return undefined;

  const names = (o: O) => [o.label, o.value, ...(o.aliases ?? [])].map(squash);
  const exact = options.find((o) => names(o).includes(wanted));
  if (exact || wanted.length < 4) return exact;

  const started = options.filter((o) => names(o).some((name) => name.startsWith(wanted)));
  return started.length === 1 ? started[0] : undefined;
}

function parseValue(field: ImportField, text: string): { value?: RowValue; problem?: string } {
  if (field.options) {
    const option = matchOption(field.options, text);
    return option
      ? { value: option.value }
      : { problem: translateNow("app.excelImport.check.invalidOption", { field: field.header, text, options: field.options.map((o) => o.label).join(", ") }) };
  }

  switch (field.type) {
    case "integer": {
      const n = Number(text);
      return Number.isInteger(n) ? { value: n } : { problem: translateNow("app.excelImport.check.wholeNumber", { field: field.header }) };
    }
    case "number": {
      // 15 digits, as Excel shows it: a formula can hold 49.500000000000007 behind "49.5".
      const n = Number(Number(text.replace(/,/g, "")).toPrecision(15));
      return Number.isFinite(n) ? { value: n } : { problem: translateNow("app.excelImport.check.number", { field: field.header }) };
    }
    case "date": {
      const date = parseDate(text);
      return date ? { value: date } : { problem: translateNow("app.excelImport.check.date", { field: field.header }) };
    }
    case "time": {
      const time = parseTime(text);
      return time ? { value: time } : { problem: translateNow("app.excelImport.check.time", { field: field.header }) };
    }
    case "boolean": {
      const word = text.toLowerCase();
      if (YES.includes(word)) return { value: true };
      if (NO.includes(word)) return { value: false };
      return { problem: translateNow("app.excelImport.check.yesNo", { field: field.header }) };
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? { value: text.toLowerCase() } : { problem: translateNow("app.excelImport.check.email", { field: field.header }) };
    default:
      return { value: text };
  }
}

export type ParsedRow = {
  rowNumber: number;
  cells: Record<string, string>;
  row: Row;
  problems: string[];
};

/** Which header in the file feeds each field (by headerKey), or undefined if the file has none. */
export function mapColumns(fields: ImportField[], headers: string[]): Record<string, string | undefined> {
  const present = new Set(headers.map(headerKey));
  const map: Record<string, string | undefined> = {};
  for (const field of fields) {
    map[field.key] = [field.header, ...(field.aliases ?? [])].map(headerKey).find((h) => present.has(h));
  }
  return map;
}

export function parseRows(fields: ImportField[], columns: Record<string, string | undefined>, rows: SheetRow[]): ParsedRow[] {
  return rows.map(({ rowNumber, cells }) => {
    const values: Record<string, RowValue> = {};
    const problems: string[] = [];

    for (const field of fields) {
      const column = columns[field.key];
      const text = column ? (cells[column] ?? "").trim() : "";

      if (text === "") {
        if (field.required && !field.shared) problems.push(translateNow("app.excelImport.check.required", { field: field.header }));
        continue;
      }

      const { value, problem } = parseValue(field, text);
      const invalid = problem ?? field.validate?.(text) ?? null;
      if (invalid) problems.push(invalid);
      if (!invalid && value !== undefined) values[field.key] = value;
    }

    return { rowNumber, cells, row: new Row(values), problems };
  });
}

/**
 * The records in the file: one per row, or per `groupBy` value. One bad row
 * holds back its whole record, so half an invoice is never saved.
 */
export function groupRows(fields: ImportField[], groupBy: string | undefined, rows: ParsedRow[]): ParsedRow[][] {
  if (!groupBy) return rows.map((row) => [row]);

  const groups = new Map<string, ParsedRow[]>();
  for (const row of rows) {
    const value = row.row.text(groupBy);
    const key = value === undefined ? `row ${row.rowNumber}` : `= ${norm(value)}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return [...groups.values()].map((group) => {
    const shared: Record<string, RowValue> = {};
    const problems: string[] = [];
    for (const field of fields.filter((f) => f.shared)) {
      const values = [...new Set(group.map((r) => r.row.raw(field.key)).filter((v) => v !== undefined))];
      if (values.length > 1) problems.push(translateNow("app.excelImport.check.disagree", { field: field.header, values: values.join(", ") }));
      else if (values.length === 1) shared[field.key] = values[0];
      // A cell that is filled in but wrong already has its own message.
      else if (field.required && group.every((r) => r.problems.length === 0)) problems.push(translateNow("app.excelImport.check.required", { field: field.header }));
    }

    const merged = group.map((r, i) => ({ ...r, row: r.row.with(shared), problems: i === 0 ? [...r.problems, ...problems] : r.problems }));
    const bad = merged.find((r) => r.problems.length > 0);
    return bad ? merged.map((r) => (r.problems.length ? r : { ...r, problems: [translateNow("app.excelImport.check.sameRecord", { n: bad.rowNumber })] })) : merged;
  });
}

export function templateColumns(fields: ImportField[], choices: Partial<Record<string, string[]>> = {}): TemplateColumn[] {
  return fields.map((field) => ({
    header: field.header,
    required: field.required,
    hint: field.hint,
    example: field.example,
    choices: field.options?.map((o) => o.label) ?? choices[field.key],
  }));
}

// ───────────────────────────── Helpers ─────────────────────────────

/** The clearest single message for why a row failed. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const details = err.errors ? Object.values(err.errors).flat() : [];
    return details.length > 0 ? details.join(" ") : err.message;
  }
  if (err instanceof Error) return err.message;
  return translateNow("common.message.somethingWrong");
}

/**
 * Failures that will hit every remaining row the same way — no point trying
 * them all. The run stops and says why.
 */
export function isFatal(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.status === 401 ||
      err.status === 403 ||
      ["plan_limit_reached", "network_error", ...ACCOUNT_BLOCKED_CODES].includes(err.code ?? ""))
  );
}

// Khmer typed in Word or Google Sheets often has invisible zero-width spaces, so two names that look the same would not match.
const norm = (value: string) => value.replace(/[\u200b-\u200d\u2060\ufeff]/g, "").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Finds records by any of their names (e.g. a branch by name or code),
 * ignoring case and extra spaces. New records can be added mid-import, so a
 * later row can refer to something an earlier row just created.
 */
export class Lookup<T> {
  private readonly map = new Map<string, T>();
  // Names shared by two different records (e.g. two employees called "Sok Dara").
  private readonly ambiguous = new Set<string>();

  constructor(
    items: T[],
    private readonly keys: ((item: T) => string | null | undefined)[],
    private readonly what: string,
  ) {
    items.forEach((item) => this.add(item));
  }

  add(item: T) {
    for (const key of this.keys) {
      const value = key(item);
      if (!value) continue;
      const existing = this.map.get(norm(value));
      if (existing === undefined) this.map.set(norm(value), item);
      else if (existing !== item) this.ambiguous.add(norm(value));
    }
  }

  /** Replaces whatever was stored under this record's names (after an update). */
  put(item: T) {
    for (const key of this.keys) {
      const value = key(item);
      if (value) this.map.set(norm(value), item);
    }
  }

  find(value: string | undefined): T | undefined {
    return value ? this.map.get(norm(value)) : undefined;
  }

  /** Like find(), but a name that matches nothing is the row's error. */
  require(value: string): T {
    if (this.ambiguous.has(norm(value))) {
      throw new RowError(translateNow("app.excelImport.check.ambiguous", { what: this.what, value }));
    }
    const item = this.find(value);
    if (!item) throw new RowError(translateNow("app.excelImport.check.notFound", { what: this.what, value }));
    return item;
  }

  names(): string[] {
    return [...new Set([...this.map.values()].map((item) => this.keys[0](item)).filter((v): v is string => Boolean(v)))].sort(
      (a, b) => a.localeCompare(b),
    );
  }
}

/** Shared option lists, so exports write exactly what imports accept. */
export const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

export function optionLabel(options: { value: string; label: string }[], value: string | null | undefined): string {
  if (!value) return "";
  return options.find((o) => o.value === value)?.label ?? value;
}

export const yesNo = (value: boolean | null | undefined) => (value == null ? "" : value ? "Yes" : "No");
