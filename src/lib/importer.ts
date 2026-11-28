import { loadOverrides } from './actions';
import { importCategory, isCategoryId, normalizeKey, type CategoryId } from './categories';
import { isISODate, parseISO, type ISODate } from './dates';
import { db, toHex, type CategoryOverride, type Entry, type SettingRow } from './db';
import { FriendlyError } from './errors';
import { readWorkbook, serialToISO, type CellValue, type SheetData, type Workbook } from './xlsx';

export class ImportError extends FriendlyError {}

export interface ImportPreview {
  kind: 'xlsx' | 'backup';
  fileName: string;
  /** The sheet the rows came from (Excel only). */
  sheetName?: string;
  /** Every entry in the file. */
  entries: Entry[];
  /** Entries Kharcha doesn't have yet. These are what Import adds. */
  fresh: Entry[];
  /** Rows with something in them but no readable date, item or amount. */
  skipped: number;
  first: ISODate;
  last: ISODate;
  total: number;
  byCategory: { category: CategoryId; amount: number; count: number }[];
  /** Backups only: remembered categories and settings to bring back. */
  overrides: CategoryOverride[];
  settings: SettingRow[];
}

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const SALT_ID = '#importSalt';

export async function previewFile(file: File): Promise<ImportPreview> {
  if (file.size > MAX_FILE_BYTES) throw new ImportError('That file is too large to be an expense log.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return previewWorkbook(file.name, bytes); // "PK": a zip
  if (/\.json$/i.test(file.name)) return previewBackup(file.name, bytes);
  throw new ImportError('Choose an Excel file (.xlsx) or a Kharcha backup (.json).');
}

// ---- Excel ---------------------------------------------------------------------------------

const HEADERS = {
  date: ['date', 'day', 'miti'],
  item: ['item', 'items', 'particulars', 'description', 'details', 'name'],
  amount: ['amount', 'amount (rs)', 'amount(rs)', 'price', 'cost', 'rs'],
  category: ['category'],
} as const;

type Columns = Record<keyof typeof HEADERS, number>;

/** The expense table: EXPENSE_LOG first, else any sheet with Date, Item and Amount headers. */
function findTable(wb: Workbook): { sheet: SheetData; header: number; col: Columns } | null {
  const rank = (s: SheetData) => (s.name.trim().toUpperCase() === 'EXPENSE_LOG' ? 1 : 0);
  for (const sheet of [...wb.sheets].sort((a, b) => rank(b) - rank(a))) {
    for (let r = 0; r < Math.min(10, sheet.rows.length); r++) {
      const names = Array.from(sheet.rows[r] ?? [], (v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''));
      const find = (options: readonly string[]) => {
        for (const o of options) {
          const i = names.indexOf(o);
          if (i !== -1) return i;
        }
        return -1;
      };
      const col: Columns = {
        date: find(HEADERS.date),
        item: find(HEADERS.item),
        amount: find(HEADERS.amount),
        category: find(HEADERS.category),
      };
      if (col.date !== -1 && col.item !== -1 && col.amount !== -1) return { sheet, header: r, col };
    }
  }
  return null;
}

function cellDate(v: CellValue, date1904: boolean): ISODate | null {
  if (typeof v === 'number') return serialToISO(v, date1904);
  if (typeof v === 'string') {
    const s = v.trim().slice(0, 10).replace(/[/.]/g, '-');
    return isISODate(s) ? s : null;
  }
  return null;
}

function cellAmount(v: CellValue): number | null {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return null;
  const s = v.replace(/rs\.?|npr|\/-|,|\s/gi, '');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface SheetRow {
  date: ISODate;
  item: string;
  key: string;
  amount: number;
  category: CategoryId;
}

export function rowsFromWorkbook(wb: Workbook): { sheetName: string; rows: SheetRow[]; skipped: number } {
  const table = findTable(wb);
  if (!table) throw new ImportError('No sheet with Date, Item and Amount columns was found.');
  const { sheet, header, col } = table;
  const rows: SheetRow[] = [];
  let skipped = 0;
  for (let r = header + 1; r < sheet.rows.length; r++) {
    const row = sheet.rows[r];
    if (!row) continue;
    const rawDate = row[col.date] ?? null;
    const rawItem = row[col.item] ?? null;
    const rawAmount = row[col.amount] ?? null;
    // Rows with nothing in these columns (formulas or notes elsewhere) are not entries.
    if (rawDate === null && (rawItem === null || rawItem === '') && rawAmount === null) continue;
    const date = cellDate(rawDate, wb.date1904);
    const item = rawItem === null ? '' : String(rawItem).trim();
    const amount = cellAmount(rawAmount);
    if (!date || !item || amount === null || !(amount > 0)) {
      skipped += 1;
      continue;
    }
    const key = normalizeKey(item);
    const sheetCategory = col.category === -1 ? '' : String(row[col.category] ?? '');
    rows.push({ date, item, key, amount: Math.round(amount * 100) / 100, category: importCategory(key, sheetCategory) });
  }
  return { sheetName: sheet.name, rows, skipped };
}

/** cyrb128 by bryc: a fast 128-bit string hash. Not for security; it only has to be stable. */
function hash128(str: string): string {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('');
}

/**
 * Stable ids, so importing the same sheet twice adds nothing new. Identical purchases on the
 * same day are numbered. The per-user salt keeps ids unique across users once sync is on.
 */
export function importIds(rows: readonly SheetRow[], salt: string): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = `${r.date}|${r.key}|${r.amount}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `x${hash128(`${salt}|${base}|${n}`)}`;
  });
}

export function importSalt(): Promise<string> {
  return db.transaction('rw', db.settings, async () => {
    const row = await db.settings.get(SALT_ID);
    if (typeof row?.value === 'string') return row.value;
    const salt = toHex(crypto.getRandomValues(new Uint8Array(12)));
    await db.settings.put({ id: SALT_ID, value: salt });
    return salt;
  });
}

const middayMs = (iso: ISODate) => {
  const { y, m, d } = parseISO(iso);
  return new Date(y, m - 1, d, 12).getTime();
};

export async function previewWorkbook(fileName: string, bytes: Uint8Array): Promise<ImportPreview> {
  const { sheetName, rows, skipped } = rowsFromWorkbook(readWorkbook(bytes));
  if (rows.length === 0) throw new ImportError(`No entries could be read from “${sheetName}”.`);
  const ids = importIds(rows, await importSalt());
  const overrides = await loadOverrides(); // categories you corrected beat the rules here too
  const now = Date.now();
  const entries = rows.map(
    (r, i): Entry => ({
      id: ids[i],
      date: r.date,
      item: r.item,
      key: r.key,
      amount: r.amount,
      category: overrides.get(r.key) ?? r.category,
      createdAt: middayMs(r.date) + i, // keeps the sheet's order within a day
      updatedAt: now,
      source: 'xlsx',
    }),
  );
  return summarise({ kind: 'xlsx', fileName, sheetName, entries, skipped, overrides: [], settings: [] });
}

// ---- Backups -------------------------------------------------------------------------------

export interface Backup {
  app: 'kharcha';
  version: 1;
  exportedAt: string;
  entries: Entry[];
  overrides: CategoryOverride[];
  settings: SettingRow[];
}

export async function backupJSON(): Promise<string> {
  const [entries, overrides, settings] = await Promise.all([
    db.entries.toArray(),
    db.overrides.toArray(),
    db.settings.toArray(),
  ]);
  const backup: Backup = { app: 'kharcha', version: 1, exportedAt: new Date().toISOString(), entries, overrides, settings };
  return JSON.stringify(backup);
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function isEntry(x: unknown): x is Entry {
  return (
    isRecord(x) &&
    typeof x.id === 'string' &&
    x.id !== '' &&
    isISODate(x.date) &&
    typeof x.item === 'string' &&
    typeof x.key === 'string' &&
    typeof x.amount === 'number' &&
    x.amount > 0 &&
    isCategoryId(x.category) &&
    typeof x.createdAt === 'number' &&
    typeof x.updatedAt === 'number' &&
    (x.source === 'app' || x.source === 'xlsx')
  );
}

const isOverride = (x: unknown): x is CategoryOverride =>
  isRecord(x) && typeof x.id === 'string' && x.id.startsWith('#') && typeof x.key === 'string' &&
  isCategoryId(x.category) && typeof x.updatedAt === 'number';

const isSetting = (x: unknown): x is SettingRow =>
  isRecord(x) && typeof x.id === 'string' && x.id.startsWith('#') && 'value' in x;

export async function previewBackup(fileName: string, bytes: Uint8Array): Promise<ImportPreview> {
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ImportError('This file is not a Kharcha backup.');
  }
  if (!isRecord(data) || data.app !== 'kharcha' || !Array.isArray(data.entries)) {
    throw new ImportError('This file is not a Kharcha backup.');
  }
  const entries = data.entries.filter(isEntry);
  if (entries.length === 0) throw new ImportError('This backup has no entries in it.');
  return summarise({
    kind: 'backup',
    fileName,
    entries,
    skipped: data.entries.length - entries.length,
    overrides: Array.isArray(data.overrides) ? data.overrides.filter(isOverride) : [],
    settings: Array.isArray(data.settings) ? data.settings.filter(isSetting) : [],
  });
}

// ---- Shared --------------------------------------------------------------------------------

type Draft = Omit<ImportPreview, 'fresh' | 'first' | 'last' | 'total' | 'byCategory'>;

async function summarise(p: Draft): Promise<ImportPreview> {
  const have = await db.entries.bulkGet(p.entries.map((e) => e.id));
  const fresh = p.entries.filter((_, i) => !have[i]);
  let first = p.entries[0].date;
  let last = first;
  let total = 0;
  const cats = new Map<CategoryId, { amount: number; count: number }>();
  for (const e of p.entries) {
    if (e.date < first) first = e.date;
    if (e.date > last) last = e.date;
    total += e.amount;
    const c = cats.get(e.category) ?? { amount: 0, count: 0 };
    c.amount += e.amount;
    c.count += 1;
    cats.set(e.category, c);
  }
  const byCategory = [...cats].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.amount - a.amount);
  return { ...p, fresh, first, last, total: Math.round(total * 100) / 100, byCategory };
}

/** Adds what Kharcha doesn't have yet. A backup also restores remembered categories and settings. */
export function commitImport(p: ImportPreview): Promise<number> {
  return db.transaction('rw', db.entries, db.overrides, db.settings, async () => {
    const have = await db.entries.bulkGet(p.fresh.map((e) => e.id));
    const toAdd = p.fresh.filter((_, i) => !have[i]);
    if (toAdd.length) await db.entries.bulkAdd(toAdd);
    if (p.overrides.length) await db.overrides.bulkPut(p.overrides);
    if (p.settings.length) {
      // Keep this device's import salt if it has one, so its own re-imports still match up.
      const ownSalt = await db.settings.get(SALT_ID);
      await db.settings.bulkPut(ownSalt ? p.settings.filter((s) => s.id !== SALT_ID) : p.settings);
    }
    return toAdd.length;
  });
}
