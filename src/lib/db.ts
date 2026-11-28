import Dexie, { type EntityTable } from 'dexie';
import type { CategoryId } from './categories';
import type { ISODate } from './dates';

export interface Entry {
  /** Random UUID, or for imported rows a salted hash of the row, so re-importing skips it. */
  id: string;
  /** The day the money was spent (AD). */
  date: ISODate;
  /** The item as typed. */
  item: string;
  /** normalizeKey(item): groups entries of the same item and keys remembered categories. */
  key: string;
  amount: number;
  category: CategoryId;
  /** Orders entries within a day. */
  createdAt: number;
  updatedAt: number;
  source: 'app' | 'xlsx';
}

/** A category the user chose for an item. Future entries of that item follow it. */
export interface CategoryOverride {
  id: string;
  key: string;
  category: CategoryId;
  updatedAt: number;
}

export interface SettingRow {
  id: string;
  value: unknown;
}

// Keys already follow Dexie Cloud's rules, so phone-laptop sync (Phase 2) can be switched on
// without changing them: string primary keys unique enough to never collide, no ++id, and
// "#"-prefixed private IDs for per-user rows such as settings.
export class KharchaDB extends Dexie {
  entries!: EntityTable<Entry, 'id'>;
  overrides!: EntityTable<CategoryOverride, 'id'>;
  settings!: EntityTable<SettingRow, 'id'>;

  constructor(name = 'kharcha') {
    super(name);
    this.version(1).stores({
      entries: 'id, date, key',
      overrides: 'id',
      settings: 'id',
    });
  }
}

export const db = new KharchaDB();

export const overrideId = (key: string) => `#cat:${key}`;

export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
