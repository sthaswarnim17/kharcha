import { normalizeKey, type CategoryId } from './categories';
import { daysBetween, type ISODate } from './dates';
import type { Entry } from './db';

/** What the app knows about one item, derived from its entries. */
export interface ItemStat {
  key: string;
  /** The most recent spelling. */
  name: string;
  lastAmount: number;
  lastDate: ISODate;
  lastCreatedAt: number;
  category: CategoryId;
  count: number;
  /** Frecency: each purchase counts 1, halving every three weeks. */
  score: number;
}

const DECAY = Math.LN2 / 21;

export function itemStats(entries: readonly Entry[], today: ISODate): Map<string, ItemStat> {
  const stats = new Map<string, ItemStat>();
  for (const e of entries) {
    let s = stats.get(e.key);
    if (!s) {
      s = {
        key: e.key,
        name: e.item,
        lastAmount: e.amount,
        lastDate: e.date,
        lastCreatedAt: e.createdAt,
        category: e.category,
        count: 0,
        score: 0,
      };
      stats.set(e.key, s);
    } else if (e.date > s.lastDate || (e.date === s.lastDate && e.createdAt > s.lastCreatedAt)) {
      s.name = e.item;
      s.lastAmount = e.amount;
      s.lastDate = e.date;
      s.lastCreatedAt = e.createdAt;
      s.category = e.category;
    }
    s.count += 1;
    s.score += Math.exp(-DECAY * Math.max(0, daysBetween(e.date, today)));
  }
  return stats;
}

const byScore = (a: ItemStat, b: ItemStat) => b.score - a.score || b.count - a.count;

/** One-tap buttons: the items bought most often lately. Rent is left out so a stray tap can't log it. */
export function quickPicks(stats: ReadonlyMap<string, ItemStat>, n = 8): ItemStat[] {
  return [...stats.values()].filter((s) => s.category !== 'rent').sort(byScore).slice(0, n);
}

/** Autocomplete: items whose name, or a word in it, starts with what was typed. */
export function suggestions(stats: ReadonlyMap<string, ItemStat>, typed: string, n = 6): ItemStat[] {
  const q = normalizeKey(typed);
  if (!q) return [];
  return [...stats.values()]
    .filter((s) => s.key.startsWith(q) || s.key.includes(` ${q}`))
    .sort(byScore)
    .slice(0, n);
}
