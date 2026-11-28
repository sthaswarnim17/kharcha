import { normalizeKey, resolveCategory, type CategoryId } from './categories';
import type { ISODate } from './dates';
import { db, newId, overrideId, type Entry } from './db';
import type { ParsedItem } from './parse';

export async function loadOverrides(): Promise<Map<string, CategoryId>> {
  const rows = await db.overrides.toArray();
  return new Map(rows.map((r) => [r.key, r.category]));
}

export async function addEntries(items: readonly ParsedItem[], date: ISODate): Promise<Entry[]> {
  const overrides = await loadOverrides();
  const now = Date.now();
  const entries: Entry[] = items.map((p, i) => {
    const key = normalizeKey(p.item);
    return {
      id: newId(),
      date,
      item: p.item.trim(),
      key,
      amount: p.amount,
      category: resolveCategory(key, overrides),
      createdAt: now + i,
      updatedAt: now + i,
      source: 'app',
    };
  });
  await db.entries.bulkAdd(entries);
  void keepDataPersistent();
  return entries;
}

export const removeEntries = (ids: string[]) => db.entries.bulkDelete(ids);

/** Puts entries back exactly as they were (used by Undo). */
export const restoreEntries = (entries: Entry[]) => db.entries.bulkPut(entries);

export interface EditInput {
  item: string;
  amount: number;
  date: ISODate;
  category: CategoryId;
}

/**
 * Saves an edited entry. A changed category is remembered for that item, so future entries
 * follow it, and with `applyToOthers` its earlier entries are moved too.
 */
export async function saveEdit(
  original: Entry,
  next: EditInput,
  applyToOthers: boolean,
): Promise<{ remembered: boolean; others: number }> {
  const item = next.item.trim();
  const key = normalizeKey(item);
  const now = Date.now();
  const categoryChanged = next.category !== original.category;
  let others = 0;
  await db.transaction('rw', db.entries, db.overrides, async () => {
    await db.entries.update(original.id, {
      item,
      key,
      amount: next.amount,
      date: next.date,
      category: next.category,
      updatedAt: now,
    });
    if (!categoryChanged) return;
    await db.overrides.put({ id: overrideId(key), key, category: next.category, updatedAt: now });
    if (applyToOthers) {
      others = await db.entries
        .where('key')
        .equals(key)
        .and((e) => e.id !== original.id && e.category !== next.category)
        .modify({ category: next.category, updatedAt: now });
    }
  });
  return { remembered: categoryChanged, others };
}

let persistAsked = false;

/**
 * Asks the browser not to evict Kharcha's data under storage pressure. Installed apps are
 * usually granted this silently; it is asked once, after the first entry, never on load.
 */
export async function keepDataPersistent(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    if (persistAsked) return false;
    persistAsked = true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function isDataPersistent(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return null;
  try {
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}
