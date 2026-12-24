/**
 * Splits a report into pages the way the print engine does, for PDFs drawn page by page:
 * tables break between rows and repeat their header, a heading stays with what follows
 * it, and the stylesheet's own break-before / break-inside / break-after are followed.
 */

export const PAGE_MM = {
  portrait: { width: 210, height: 297 },
  landscape: { width: 297, height: 210 },
  side: 12,
  top: 12,
  bottom: 14,
} as const;

export type PdfPage = { content: HTMLElement; landscape: boolean };

/** The smallest piece that is never split: a block, or one table row. */
type Piece = {
  node: Element;
  /** Wrappers from the body down (section, table, tbody…), rebuilt on every page so the styles still match. */
  wrappers: Element[];
  landscape: boolean;
  newPage: boolean;
  keepWithNext: boolean;
};

const mm = (value: number) => (value / 25.4) * 96;

export function paginate(doc: Document, landscape: boolean): PdfPage[] {
  const view = doc.defaultView!;
  const contentWidth = (wide: boolean) => mm(PAGE_MM[wide ? "landscape" : "portrait"].width - PAGE_MM.side * 2);
  const contentHeight = (wide: boolean) => mm(PAGE_MM[wide ? "landscape" : "portrait"].height - PAGE_MM.top - PAGE_MM.bottom);

  // Lay the report out at the paper's width first, so measured columns are the printed ones.
  const extra = doc.createElement("style");
  // Drawn letter by letter, spaced-out Khmer would lose its joined shapes. Fixed-width digits
  // are measured but not drawn, which would leave gaps in times ("17 :00").
  extra.textContent = "* { letter-spacing: 0 !important; font-variant-numeric: normal !important; }";
  doc.head.append(extra);
  doc.body.style.width = `${contentWidth(landscape)}px`;
  doc.querySelectorAll<HTMLElement>(".landscape").forEach((el) => (el.style.width = `${contentWidth(true)}px`));

  const pieces: Piece[] = [];
  let breakPending = false;

  function add(node: Element, wrappers: Element[], wide: boolean, keepWithNext: boolean) {
    pieces.push({ node, wrappers, landscape: wide, newPage: breakPending, keepWithNext });
    breakPending = false;
  }

  function collect(el: Element, wrappers: Element[], wide: boolean) {
    const style = view.getComputedStyle(el);
    if (style.breakBefore === "page") breakPending = true;
    wide ||= el.classList.contains("landscape");

    if (el instanceof (view as unknown as typeof globalThis).HTMLTableElement && el.tBodies.length > 0) {
      for (const row of el.querySelectorAll("tbody > tr, tfoot > tr")) {
        // Month and group rows are headings for the rows under them.
        add(row, [...wrappers, el, row.parentElement!], wide, row.matches(".month, .group"));
      }
      return;
    }
    // Plain wrappers are opened up; grids, cards and "avoid" blocks stay whole.
    if (/^(SECTION|ARTICLE|DIV)$/.test(el.tagName) && style.display === "block" && !style.breakInside.startsWith("avoid") && style.breakAfter !== "avoid" && el.children.length > 0) {
      for (const child of el.children) collect(child, [...wrappers, el], wide);
      return;
    }
    add(el, wrappers, wide, style.breakAfter === "avoid");
  }
  for (const el of doc.body.children) collect(el, [], landscape);

  // Column widths, fixed up front: a table split over pages would size each part by its own rows.
  const columns = new Map<Element, number[]>();
  for (const table of doc.querySelectorAll("table")) {
    const row = [...table.rows].find((r) => r.cells.length > 0 && [...r.cells].every((c) => c.colSpan === 1));
    if (row) columns.set(table, [...row.cells].map((c) => c.getBoundingClientRect().width));
  }

  /** An empty copy of a wrapper; a table's copy brings its columns and header along. */
  function shell(source: Element): Element {
    const copy = source.cloneNode(false) as HTMLElement;
    const widths = columns.get(source);
    if (widths) {
      copy.style.tableLayout = "fixed";
      const group = doc.createElement("colgroup");
      for (const width of widths) {
        const col = doc.createElement("col");
        col.style.width = `${width}px`;
        group.append(col);
      }
      copy.append(group);
    }
    if (source.tagName === "TABLE") {
      const head = source.querySelector("thead");
      if (head) copy.append(head.cloneNode(true));
    }
    return copy;
  }

  doc.body.replaceChildren();
  const pages: PdfPage[] = [];
  let page: PdfPage | null = null;
  // The wrappers open at the bottom of the page: [original, its copy on this page].
  let open: [Element, Element][] = [];

  function startPage(wide: boolean): PdfPage {
    // Only the page being filled is in the document: long reports stay quick to measure.
    page?.content.remove();
    const content = doc.createElement("div");
    content.style.cssText = `display:flow-root;width:${contentWidth(wide)}px`;
    doc.body.append(content);
    page = { content, landscape: wide };
    pages.push(page);
    open = [];
    return page;
  }

  /** Adds pieces to the page and returns what was created, to take back if it doesn't fit. */
  function place(target: PdfPage, batch: Piece[]): Element[] {
    const created: Element[] = [];
    for (const piece of batch) {
      let shared = 0;
      while (shared < piece.wrappers.length && open[shared]?.[0] === piece.wrappers[shared]) shared++;
      open = open.slice(0, shared);
      for (const wrapper of piece.wrappers.slice(shared)) {
        const copy = shell(wrapper);
        (open.at(-1)?.[1] ?? target.content).append(copy);
        created.push(copy);
        open.push([wrapper, copy]);
      }
      (open.at(-1)?.[1] ?? target.content).append(piece.node);
      created.push(piece.node);
    }
    return created;
  }

  let batch: Piece[] = [];
  pieces.forEach((piece, i) => {
    batch.push(piece);
    // Headings wait for the piece they introduce, so they move to the next page together.
    if (piece.keepWithNext && i < pieces.length - 1) return;

    const wide = batch[0].landscape;
    let target = page;
    if (!target || batch.some((p) => p.newPage) || target.landscape !== wide) target = startPage(wide);

    const before = open;
    const empty = target.content.childElementCount === 0;
    const created = place(target, batch);
    if (!empty && target.content.getBoundingClientRect().height > contentHeight(wide)) {
      created.reverse().forEach((el) => el.remove());
      open = before;
      place(startPage(wide), batch);
    }
    batch = [];
  });

  doc.body.style.width = "";
  return pages;
}
