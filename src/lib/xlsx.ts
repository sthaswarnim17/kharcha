import { strFromU8, unzipSync } from 'fflate';
import { FriendlyError } from './errors';

// A small .xlsx reader: just enough SpreadsheetML for an expense log (cell values, shared and
// inline strings, cached formula results). Loaded only when you import a file.

export type CellValue = string | number | boolean | null;

export interface SheetData {
  name: string;
  /** rows[r][c], zero-based. Empty rows and cells are holes. */
  rows: CellValue[][];
}

export interface Workbook {
  sheets: SheetData[];
  /** Mac-era workbooks count days from 1904. */
  date1904: boolean;
}

export class NotAWorkbookError extends FriendlyError {}

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function readWorkbook(data: Uint8Array): Workbook {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data, {
      filter: (f) => f.name.startsWith('xl/') && /\.(xml|rels)$/.test(f.name),
    });
  } catch {
    throw new NotAWorkbookError('This file is not an Excel (.xlsx) workbook.');
  }
  const parse = (path: string): Document | null => {
    const bytes = files[path];
    return bytes ? new DOMParser().parseFromString(strFromU8(bytes), 'application/xml') : null;
  };

  const book = parse('xl/workbook.xml');
  if (!book) throw new NotAWorkbookError('This file is not an Excel (.xlsx) workbook.');
  const flag = byTag(book, 'workbookPr')[0]?.getAttribute('date1904') ?? '';
  const date1904 = flag === '1' || flag === 'true';

  const targets = new Map<string, string>();
  const rels = parse('xl/_rels/workbook.xml.rels');
  if (rels) {
    for (const r of byTag(rels, 'Relationship')) targets.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '');
  }
  const shared = readSharedStrings(parse('xl/sharedStrings.xml'));

  const sheets: SheetData[] = [];
  for (const s of byTag(book, 'sheet')) {
    const target = targets.get(s.getAttributeNS(REL_NS, 'id') || s.getAttribute('r:id') || '');
    if (!target) continue;
    const doc = parse(target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
    if (doc) sheets.push({ name: s.getAttribute('name') ?? '', rows: readRows(doc, shared) });
  }
  return { sheets, date1904 };
}

/** Excel date serial to an ISO date; the time of day is dropped. */
export function serialToISO(serial: number, date1904 = false): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2_958_465) return null;
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(base + Math.floor(serial) * 86_400_000).toISOString().slice(0, 10);
}

function byTag(node: Document | Element, localName: string): Element[] {
  return Array.from(node.getElementsByTagNameNS('*', localName));
}

function children(el: Element, localName: string): Element[] {
  return Array.from(el.children).filter((c) => c.localName === localName);
}

/** Text of a shared or inline string, including rich-text runs but not phonetic hints. */
function richText(el: Element): string {
  let out = '';
  for (const c of Array.from(el.children)) {
    if (c.localName === 't') out += c.textContent ?? '';
    else if (c.localName === 'r') for (const t of children(c, 't')) out += t.textContent ?? '';
  }
  return out;
}

function readSharedStrings(doc: Document | null): string[] {
  return doc ? byTag(doc, 'si').map(richText) : [];
}

function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break;
    n = n * 26 + (code - 64);
  }
  return n - 1;
}

function readRows(doc: Document, shared: string[]): CellValue[][] {
  const rows: CellValue[][] = [];
  let nextRow = 0;
  for (const row of byTag(doc, 'row')) {
    const r = Number(row.getAttribute('r'));
    const ri = Number.isInteger(r) && r >= 1 ? r - 1 : nextRow;
    nextRow = ri + 1;
    const cells: CellValue[] = [];
    let nextCol = 0;
    for (const c of children(row, 'c')) {
      const ref = c.getAttribute('r');
      const ci = ref ? columnIndex(ref) : nextCol;
      nextCol = ci + 1;
      cells[ci] = cellValue(c, shared);
    }
    rows[ri] = cells;
  }
  return rows;
}

function cellValue(c: Element, shared: string[]): CellValue {
  const v = children(c, 'v')[0]?.textContent ?? null;
  switch (c.getAttribute('t')) {
    case 's':
      return v === null ? null : (shared[Number(v)] ?? null);
    case 'str':
    case 'd':
      return v;
    case 'inlineStr': {
      const is = children(c, 'is')[0];
      return is ? richText(is) : null;
    }
    case 'b':
      return v === '1';
    case 'e':
      return null;
    default: {
      if (v === null || v.trim() === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : v;
    }
  }
}
