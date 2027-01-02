"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  SearchX,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/dashboard/shared/empty-state";
import { useT, type TKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * A reusable list view: search, filters, sortable columns and pagination on
 * a real table for desktop, and the same rows as stacked cards on mobile.
 * Everything runs client-side over the `data` you pass in.
 */

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Makes the column sortable by this value. */
  sortValue?: (row: T) => string | number | null | undefined;
  /**
   * Words for the two directions in the Sort menu. Worked out from the values
   * when left out: "A → Z" for text, "Low → High" for numbers, "Oldest first"
   * for dates.
   */
  sortLabels?: [ascending: string, descending: string];
  /** Text this column contributes to the search box. */
  searchValue?: (row: T) => string | null | undefined;
  /** Used as the card heading on mobile. Defaults to the first column. */
  primary?: boolean;
  /** Left out of the mobile card. */
  hideOnMobile?: boolean;
  /** Takes the whole width of the mobile card instead of half — for wide content like a week strip. */
  fullWidthOnMobile?: boolean;
  /** Extra classes for this column's header and cells on desktop. */
  className?: string;
};

type Option = { value: string; label: string };

export type DataTableFilter<T> =
  | {
      type: "select";
      id: string;
      label: string;
      options: Option[];
      getValue: (row: T) => string | null | undefined;
      /** For rows that can match several options (e.g. a list of tags). Defaults to getValue(row) === selected. */
      matches?: (row: T, selected: string) => boolean;
      /** Lets people type to find an option — for long lists. */
      searchable?: boolean;
    }
  | {
      type: "date-range";
      id: string;
      label: string;
      /** Must return an ISO date (YYYY-MM-DD). */
      getValue: (row: T) => string | null | undefined;
    };

export type DataTableProps<T> = {
  /** `null` means "still loading". */
  data: T[] | null;
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string | number;
  searchPlaceholder?: string;
  filters?: DataTableFilter<T>[];
  /** Buttons for the last column on desktop / the bottom of each card on mobile. */
  rowActions?: (row: T) => React.ReactNode;
  actionsHeader?: string;
  onRowClick?: (row: T) => void;
  /** Shown when `data` is empty. */
  emptyState: { icon: LucideIcon; title: string; description?: string; action?: React.ReactNode };
  /** Extra controls placed next to the search box. */
  toolbar?: React.ReactNode;
  /**
   * Turns on a checkbox per row. Once something is ticked, a bar above the
   * table shows the count and these actions for the ticked rows.
   */
  bulkActions?: (selected: T[], clearSelection: () => void) => React.ReactNode;
  initialSort?: { columnId: string; direction: "asc" | "desc" };
  /**
   * Filters already set when the table first shows, e.g. from a link ("pending
   * only"). Keyed by filter id; a date range uses "<id>.from" / "<id>.to".
   * Read once — give the table a new key to apply different ones.
   */
  initialFilters?: Record<string, string>;
  pageSizeOptions?: number[];
  defaultPageSize?: number;
  /**
   * `data` is one page the server already searched, filtered and sorted. The
   * table then shows every row as it came, without its own search, sort or
   * paging: the page using it draws those and asks the server.
   */
  serverPaged?: boolean;
  /**
   * Draws the current page's rows yourself (e.g. a card grid) instead of the
   * table / phone cards. Search, filters, sort, paging and the bulk bar still
   * come from the table. `checkbox` is null when there are no bulk actions.
   * `allRows` is every row after search, filters and sort (not just this page) — for totals.
   * `anySelected` is true while anything is ticked (e.g. to keep every card's tick box visible).
   */
  renderRows?: (
    rows: T[],
    helpers: { checkbox: (row: T) => React.ReactNode; isSelected: (row: T) => boolean; allRows: T[]; anySelected: boolean },
  ) => React.ReactNode;
};

type Sort = { columnId: string; direction: "asc" | "desc" } | null;

const SELECT_CLASS =
  "h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** "A → Z" for text, "Low → High" for numbers, "Oldest first" for dates — judged by the first value present. */
function sortLabelsFor<T>(getValue: (row: T) => string | number | null | undefined, rows: T[]): [TKey, TKey] {
  const sample = rows.map(getValue).find((value) => value != null && value !== "");
  if (typeof sample === "number") return ["common.table.sortLow", "common.table.sortHigh"];
  if (typeof sample === "string" && /^\d{4}-\d{2}-\d{2}/.test(sample)) return ["common.table.sortOldest", "common.table.sortNewest"];
  return ["common.table.sortAsc", "common.table.sortDesc"];
}

/*
 * When a table is wider than the screen (a laptop with the sidebar open), the
 * first column and the actions stay pinned while the columns between scroll,
 * so you always see whose row it is and can always reach its buttons. Pinned
 * cells need a solid background; the header / hover / selected tints are
 * layered on top of it so they look the same as the rest of the row.
 */
const PIN_BODY =
  "sticky z-10 bg-card bg-linear-to-r group-hover:from-accent/40 group-hover:to-accent/40 group-data-[state=selected]:from-muted group-data-[state=selected]:to-muted";
const PIN_HEAD = "sticky z-10 bg-card bg-linear-to-r from-muted/60 to-muted/60";
const PIN_LEFT_EDGE = "shadow-[inset_-1px_0_0_var(--color-border)]";
const PIN_RIGHT_EDGE = "right-0 shadow-[inset_1px_0_0_var(--color-border)]";

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function DataTable<T>({
  data,
  columns,
  getRowId,
  searchPlaceholder,
  filters = [],
  rowActions,
  actionsHeader,
  onRowClick,
  emptyState,
  toolbar,
  bulkActions,
  initialSort,
  initialFilters,
  pageSizeOptions = [10, 25, 50],
  defaultPageSize,
  serverPaged = false,
  renderRows,
}: DataTableProps<T>) {
  const t = useT();
  const [search, setSearch] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>(initialFilters ?? {});
  const [sort, setSort] = useState<Sort>(initialSort ?? null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize ?? pageSizeOptions[0]);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string | number>>(new Set());

  const hasActiveFilters = search.trim() !== "" || Object.values(filterValues).some((v) => v !== "");

  const rows = useMemo(() => {
    let result = data ?? [];

    const query = search.trim().toLowerCase();
    if (query) {
      result = result.filter((row) =>
        columns.some((column) => column.searchValue?.(row)?.toLowerCase().includes(query)),
      );
    }

    for (const filter of filters) {
      if (filter.type === "select") {
        const selected = filterValues[filter.id];
        if (selected) {
          result = result.filter((row) => (filter.matches ? filter.matches(row, selected) : filter.getValue(row) === selected));
        }
      } else {
        const from = filterValues[`${filter.id}.from`];
        const to = filterValues[`${filter.id}.to`];
        if (from) result = result.filter((row) => (filter.getValue(row) ?? "") >= from);
        if (to) result = result.filter((row) => (filter.getValue(row) ?? "9999-12-31") <= to);
      }
    }

    const sortColumn = sort ? columns.find((column) => column.id === sort.columnId) : undefined;
    if (sort && sortColumn?.sortValue) {
      const getSortValue = sortColumn.sortValue;
      result = [...result].sort((x, y) => {
        const a = getSortValue(x);
        const b = getSortValue(y);
        // Empty values always sort last, whichever direction is chosen.
        if (a == null || b == null) return a == null && b == null ? 0 : a == null ? 1 : -1;
        const order = compareValues(a, b);
        return sort.direction === "asc" ? order : -order;
      });
    }

    return result;
  }, [data, columns, filters, search, filterValues, sort]);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const pageRows = serverPaged ? rows : rows.slice(start, start + pageSize);

  // Looked up in `data`, so rows that disappear on a reload drop out of the selection by themselves.
  const selectedRows = bulkActions && data ? data.filter((row) => selectedIds.has(getRowId(row))) : [];
  const pageSelected = pageRows.filter((row) => selectedIds.has(getRowId(row))).length;
  const allPageSelected = pageRows.length > 0 && pageSelected === pageRows.length;

  function setSelected(ids: (string | number)[], selected: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  const clearSelection = () => setSelectedIds(new Set());

  function rowCheckbox(row: T) {
    const id = getRowId(row);
    return (
      <input
        type="checkbox"
        aria-label={t("common.table.selectRow")}
        checked={selectedIds.has(id)}
        onChange={(e) => setSelected([id], e.target.checked)}
        className="size-4 cursor-pointer rounded border-input accent-primary"
      />
    );
  }

  /** Ticks or unticks every row on this page (table header, or the bar above cards). */
  function pageCheckbox() {
    return (
      <input
        type="checkbox"
        aria-label={t("common.table.selectPage")}
        checked={allPageSelected}
        ref={(el) => {
          if (el) el.indeterminate = pageSelected > 0 && !allPageSelected;
        }}
        onChange={(e) => setSelected(pageRows.map(getRowId), e.target.checked)}
        className="size-4 cursor-pointer rounded border-input accent-primary"
      />
    );
  }

  function updateSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function updateFilter(key: string, value: string) {
    setFilterValues((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function clearAll() {
    setSearch("");
    setFilterValues({});
    setPage(1);
  }

  function toggleSort(columnId: string) {
    setSort((current) => {
      if (current?.columnId !== columnId) return { columnId, direction: "asc" };
      if (current.direction === "asc") return { columnId, direction: "desc" };
      return null;
    });
    setPage(1);
  }

  // Every sortable column in both directions, for the Sort menu (phones have no headers to click).
  const sortOptions = columns
    .filter((column) => column.sortValue)
    .flatMap((column) => {
      const [asc, desc] = column.sortLabels ?? sortLabelsFor(column.sortValue!, data ?? []).map((key) => t(key));
      return [
        { value: `${column.id}:asc`, label: `${column.header}: ${asc}` },
        { value: `${column.id}:desc`, label: `${column.header}: ${desc}` },
      ];
    });

  function chooseSort(value: string) {
    if (!value) {
      setSort(initialSort ?? null);
    } else {
      const [columnId, direction] = value.split(":") as [string, "asc" | "desc"];
      setSort({ columnId, direction });
    }
    setPage(1);
  }

  const primaryColumn = columns.find((column) => column.primary) ?? columns[0];
  const cardColumns = columns.filter((column) => column !== primaryColumn && !column.hideOnMobile);
  const showToolbar = Boolean(!serverPaged && data && data.length > 0);

  if (data !== null && data.length === 0) {
    return <EmptyState {...emptyState} />;
  }

  return (
    <div className="flex flex-col gap-4">
      {showToolbar && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => updateSearch(e.target.value)}
              placeholder={searchPlaceholder ?? t("common.table.search")}
              aria-label={t("common.action.search")}
              className="pl-8"
            />
          </div>

          {filters.map((filter) =>
            filter.type === "select" && filter.searchable ? (
              <SearchableSelect
                key={filter.id}
                ariaLabel={filter.label}
                placeholder={t("common.table.filterAll", { label: filter.label })}
                options={filter.options}
                value={filterValues[filter.id] ?? ""}
                onChange={(value) => updateFilter(filter.id, value)}
              />
            ) : filter.type === "select" ? (
              <select
                key={filter.id}
                aria-label={filter.label}
                value={filterValues[filter.id] ?? ""}
                onChange={(e) => updateFilter(filter.id, e.target.value)}
                className={SELECT_CLASS}
              >
                <option value="">{t("common.table.filterAll", { label: filter.label })}</option>
                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              // On a phone the two dates share one full-width row instead of running off the screen.
              <div key={filter.id} className="flex w-full items-center gap-1.5 sm:w-auto">
                <span className="shrink-0 text-xs text-muted-foreground">{filter.label}</span>
                <Input
                  type="date"
                  aria-label={t("common.table.rangeFrom", { label: filter.label })}
                  value={filterValues[`${filter.id}.from`] ?? ""}
                  onChange={(e) => updateFilter(`${filter.id}.from`, e.target.value)}
                  className="min-w-0 flex-1 sm:w-auto sm:flex-none"
                />
                <span className="shrink-0 text-xs text-muted-foreground">{t("common.table.to")}</span>
                <Input
                  type="date"
                  aria-label={t("common.table.rangeTo", { label: filter.label })}
                  value={filterValues[`${filter.id}.to`] ?? ""}
                  onChange={(e) => updateFilter(`${filter.id}.to`, e.target.value)}
                  className="min-w-0 flex-1 sm:w-auto sm:flex-none"
                />
              </div>
            ),
          )}

          {sortOptions.length > 0 && (
            <select
              aria-label={t("common.table.sort")}
              value={sort ? `${sort.columnId}:${sort.direction}` : ""}
              onChange={(e) => chooseSort(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">{t("common.table.sortDefault")}</option>
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {t("common.table.sortBy", { label: option.label })}
                </option>
              ))}
            </select>
          )}

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
              <X className="size-3.5" />
              {t("common.table.clear")}
            </Button>
          )}

          {toolbar && <div className="ml-auto flex items-center gap-2">{toolbar}</div>}
        </div>
      )}

      {data === null && (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("common.table.loading")}>
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {data !== null && rows.length === 0 && (
        <EmptyState
          icon={SearchX}
          title={t("common.table.noResults")}
          description={t("common.table.noResultsHint")}
          action={
            <Button type="button" variant="outline" size="sm" onClick={clearAll}>
              {t("common.table.clearAll")}
            </Button>
          }
        />
      )}

      {data !== null && rows.length > 0 && (
        <>
          {bulkActions && selectedRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm">
              <span className="font-medium">{t("common.table.selected", { n: selectedRows.length })}</span>
              {selectedRows.length < rows.length && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(rows.map(getRowId), true)}>
                  {t("common.table.selectAll", { n: rows.length })}
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
                {t("common.table.clearSelection")}
              </Button>
              <div className="ml-auto flex items-center gap-2">{bulkActions(selectedRows, clearSelection)}</div>
            </div>
          )}

          {/* Cards have no header row, so "select this page" gets its own line. */}
          {renderRows && bulkActions && (
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              {pageCheckbox()}
              {t("common.table.selectPage")}
            </label>
          )}

          {renderRows &&
            renderRows(pageRows, {
              checkbox: (row) => (bulkActions ? rowCheckbox(row) : null),
              isSelected: (row) => selectedIds.has(getRowId(row)),
              allRows: rows,
              anySelected: selectedIds.size > 0,
            })}

          {/* Desktop: a real table. */}
          {!renderRows && (
          <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  {bulkActions && (
                    <TableHead className={cn("left-0 w-12 min-w-12 max-w-12", PIN_HEAD)}>{pageCheckbox()}</TableHead>
                  )}
                  {columns.map((column, index) => {
                    const sorted = sort?.columnId === column.id ? sort.direction : null;

                    return (
                      <TableHead
                        key={column.id}
                        className={cn(column.className, index === 0 && [PIN_HEAD, PIN_LEFT_EDGE, bulkActions ? "left-12" : "left-0"])}
                        aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
                      >
                        {column.sortValue ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(column.id)}
                            className="-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground"
                          >
                            {column.header}
                            {sorted === "asc" ? (
                              <ArrowUp className="size-3.5" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="size-3.5" />
                            ) : (
                              <ChevronsUpDown className="size-3.5 opacity-40" />
                            )}
                          </button>
                        ) : (
                          column.header
                        )}
                      </TableHead>
                    );
                  })}
                  {rowActions && <TableHead className={cn("text-right", PIN_HEAD, PIN_RIGHT_EDGE)}>{actionsHeader ?? t("common.table.actions")}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((row) => (
                  <TableRow
                    key={getRowId(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn("group", onRowClick && "cursor-pointer")}
                    data-state={selectedIds.has(getRowId(row)) ? "selected" : undefined}
                  >
                    {bulkActions && (
                      <TableCell className={cn("left-0 w-12 min-w-12 max-w-12", PIN_BODY)} onClick={(e) => e.stopPropagation()}>
                        {rowCheckbox(row)}
                      </TableCell>
                    )}
                    {columns.map((column, index) => (
                      <TableCell
                        key={column.id}
                        className={cn(column.className, index === 0 && [PIN_BODY, PIN_LEFT_EDGE, bulkActions ? "left-12" : "left-0"])}
                      >
                        {column.cell(row)}
                      </TableCell>
                    ))}
                    {rowActions && (
                      <TableCell className={cn("text-right", PIN_BODY, PIN_RIGHT_EDGE)}>
                        {/* Only the buttons keep the click: the empty space beside them still opens the row. */}
                        <div className="ml-auto flex w-fit justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          {rowActions(row)}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile: the same rows as cards. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {pageRows.map((row) => (
              <li
                key={getRowId(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "rounded-xl border border-border bg-card p-4 shadow-sm",
                  onRowClick && "cursor-pointer active:bg-muted/50",
                )}
              >
                <div className="flex items-start gap-3">
                  {bulkActions && (
                    <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                      {rowCheckbox(row)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-sm font-semibold">{primaryColumn.cell(row)}</div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                  {cardColumns.map((column) => (
                    <div key={column.id} className={cn("min-w-0", column.fullWidthOnMobile && "col-span-2")}>
                      <dt className="text-xs text-muted-foreground">{column.header}</dt>
                      <dd className="mt-0.5 break-words text-sm">{column.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
                {/* A row with no actions (e.g. an already reviewed request) gets no empty footer. */}
                {rowActions?.(row) != null && (
                  <div className="mt-3 border-t border-border pt-3">
                    <div className="ml-auto flex w-fit flex-wrap justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                      {rowActions(row)}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          </>
          )}

          {!serverPaged && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <p>
              {t("common.table.showing", { from: start + 1, to: Math.min(start + pageSize, rows.length), total: rows.length })}
              {hasActiveFilters && data.length !== rows.length ? t("common.table.filteredFrom", { n: data.length }) : ""}
            </p>
            <div className="flex items-center gap-2">
              <select
                aria-label={t("common.table.rowsPerPage")}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className={SELECT_CLASS}
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {t("common.table.perPage", { n: size })}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("common.table.previousPage")}
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-16 text-center tabular-nums">
                {currentPage} / {pageCount}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("common.table.nextPage")}
                disabled={currentPage >= pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
          )}
        </>
      )}
    </div>
  );
}
