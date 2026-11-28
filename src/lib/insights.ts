import { countsTowardBudget, periodOf, type BudgetSettings, type Period } from './budget';
import type { CategoryId } from './categories';
import { addDays, daysBetween, type ISODate } from './dates';
import type { Entry } from './db';

// Everything the Insights screen shows is computed here, from entries alone.

/** Everyday extras: where small, frequent buys add up and cutting back is easiest. */
export const OPTIONAL_CATEGORIES: ReadonlySet<CategoryId> = new Set<CategoryId>(['snacks', 'eating-out', 'events']);

/** A month is "well logged" when no stretch longer than this went unlogged. */
const MAX_GAP_DAYS = 7;
const MIN_LOGGED_DAYS = 4;
/** "Your usual month" is the median of up to this many earlier full, well-logged months. */
const USUAL_WINDOW = 6;

export interface MonthStat {
  period: Period;
  entries: Entry[];
  /** Spending that counts toward the budget. */
  counted: number;
  /** Rent & bills while they are kept outside the budget. */
  outside: number;
  byCategory: Map<CategoryId, number>;
  /** Days of this month inside the logging window, up to today. */
  daysElapsed: number;
  daysInPeriod: number;
  /** Days with at least one entry. */
  daysLogged: number;
  /** Longest run of days with nothing logged (today is not counted until it is over). */
  longestGap: number;
  inProgress: boolean;
  /** Over, and logged from its first day (the month logging started in is not complete). */
  complete: boolean;
  wellLogged: boolean;
}

const byDate = (a: Entry, b: Entry) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt);
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

export function median(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** One row per budget month, oldest first, from the first entry's month to today's. */
export function monthStats(entries: readonly Entry[], s: BudgetSettings, today: ISODate): MonthStat[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort(byDate);
  const first = sorted[0].date;
  const last = sorted[sorted.length - 1].date > today ? sorted[sorted.length - 1].date : today;
  const months: MonthStat[] = [];
  let i = 0;
  for (
    let period = periodOf(first, s.monthMode);
    period.start <= last;
    period = periodOf(addDays(period.end, 1), s.monthMode)
  ) {
    const inMonth: Entry[] = [];
    while (i < sorted.length && sorted[i].date <= period.end) inMonth.push(sorted[i++]);

    let counted = 0;
    let outside = 0;
    const byCategory = new Map<CategoryId, number>();
    const logged = new Set<ISODate>();
    for (const e of inMonth) {
      if (countsTowardBudget(e, s)) counted += e.amount;
      else outside += e.amount;
      byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
      logged.add(e.date);
    }

    const inProgress = period.start <= today && today <= period.end;
    const activeStart = period.start > first ? period.start : first;
    const activeEnd = period.end < today ? period.end : today;
    const daysElapsed = activeEnd >= activeStart ? daysBetween(activeStart, activeEnd) + 1 : 0;

    // Today only counts as a gap once it is over.
    const gapEnd = inProgress ? addDays(today, -1) : activeEnd;
    let longestGap = 0;
    let run = 0;
    for (let d = activeStart; d <= gapEnd; d = addDays(d, 1)) {
      run = logged.has(d) ? 0 : run + 1;
      if (run > longestGap) longestGap = run;
    }

    months.push({
      period,
      entries: inMonth,
      counted,
      outside,
      byCategory,
      daysElapsed,
      daysInPeriod: daysBetween(period.start, period.end) + 1,
      daysLogged: logged.size,
      longestGap,
      inProgress,
      complete: !inProgress && period.end < today && activeStart === period.start,
      wellLogged: logged.size >= MIN_LOGGED_DAYS && longestGap <= MAX_GAP_DAYS,
    });
  }
  return months;
}

/** Up to six earlier months that were complete and well logged, most recent first. */
export function usualMonths(months: readonly MonthStat[], index: number): MonthStat[] {
  const out: MonthStat[] = [];
  for (let j = index - 1; j >= 0 && out.length < USUAL_WINDOW; j--) {
    if (months[j].complete && months[j].wellLogged) out.push(months[j]);
  }
  return out;
}

/**
 * How far into its month `m` is, so a month still running is compared with what is usually
 * spent by this point, not with a whole month.
 */
export const elapsedShare = (m: MonthStat) => (m.inProgress ? m.daysElapsed / m.daysInPeriod : 1);

export interface Usual {
  /** Median spend of the usual months, scaled to how far into the month `m` is. */
  total: number;
  byCategory: Map<CategoryId, number>;
  basedOn: number;
}

export function usualFor(months: readonly MonthStat[], index: number): Usual | null {
  const pool = usualMonths(months, index);
  if (pool.length < 2) return null;
  const scale = elapsedShare(months[index]);
  const categories = new Set<CategoryId>();
  for (const m of pool) for (const c of m.byCategory.keys()) categories.add(c);
  const byCategory = new Map<CategoryId, number>();
  for (const c of categories) byCategory.set(c, median(pool.map((m) => m.byCategory.get(c) ?? 0)) * scale);
  return { total: median(pool.map((m) => m.counted)) * scale, byCategory, basedOn: pool.length };
}

/** Where a month still running is headed at its current pace. */
export function projectedTotal(m: MonthStat): number | null {
  if (!m.inProgress || !m.wellLogged || m.daysElapsed < 5) return null;
  return (m.counted / m.daysElapsed) * m.daysInPeriod;
}

export interface ItemTotal {
  key: string;
  name: string;
  count: number;
  total: number;
  /** The median price paid. */
  typical: number;
}

export function topItems(entries: readonly Entry[], n = 5, by: 'total' | 'count' = 'total'): ItemTotal[] {
  const groups = new Map<string, Entry[]>();
  for (const e of [...entries].sort(byDate)) {
    const g = groups.get(e.key);
    if (g) g.push(e);
    else groups.set(e.key, [e]);
  }
  const items = [...groups].map(([key, es]) => ({
    key,
    name: es[es.length - 1].item,
    count: es.length,
    total: sum(es.map((e) => e.amount)),
    typical: median(es.map((e) => e.amount)),
  }));
  const order =
    by === 'total'
      ? (a: ItemTotal, b: ItemTotal) => b.total - a.total || b.count - a.count
      : (a: ItemTotal, b: ItemTotal) => b.count - a.count || b.total - a.total;
  return items.sort(order).slice(0, n);
}

export interface Extras {
  count: number;
  total: number;
  /** Share of the month's budgeted spending. */
  share: number;
  /** A year of this, at this month's pace. Null when too little of the month has passed. */
  perYear: number | null;
  top: ItemTotal[];
}

/** The small, optional buys in a month (snacks, eating out, events). */
export function extras(m: MonthStat): Extras | null {
  const optional = m.entries.filter((e) => OPTIONAL_CATEGORIES.has(e.category));
  if (optional.length === 0) return null;
  const total = sum(optional.map((e) => e.amount));
  return {
    count: optional.length,
    total,
    share: m.counted > 0 ? total / m.counted : 0,
    // A pace is only worth projecting from a month that was actually logged.
    perYear: m.wellLogged && m.daysElapsed >= 7 ? (total / m.daysElapsed) * 365 : null,
    top: topItems(optional, 4, 'count'),
  };
}

export interface DayStat {
  date: ISODate;
  counted: number;
  outside: number;
  entries: Entry[];
}

export function dayStats(m: MonthStat, s: BudgetSettings): Map<ISODate, DayStat> {
  const days = new Map<ISODate, DayStat>();
  for (const e of m.entries) {
    let d = days.get(e.date);
    if (!d) {
      d = { date: e.date, counted: 0, outside: 0, entries: [] };
      days.set(e.date, d);
    }
    if (countsTowardBudget(e, s)) d.counted += e.amount;
    else d.outside += e.amount;
    d.entries.push(e);
  }
  return days;
}

export interface Overall {
  first: ISODate;
  count: number;
  total: number;
  /** Average budgeted spending per day across full, well-logged months. */
  perDay: number | null;
  fullMonths: number;
  underBudget: number;
}

export function overall(entries: readonly Entry[], months: readonly MonthStat[], budget: number): Overall | null {
  if (entries.length === 0) return null;
  const good = months.filter((m) => m.complete && m.wellLogged);
  const days = sum(good.map((m) => m.daysInPeriod));
  return {
    first: [...entries].sort(byDate)[0].date,
    count: entries.length,
    total: sum(entries.map((e) => e.amount)),
    perDay: days > 0 ? sum(good.map((m) => m.counted)) / days : null,
    fullMonths: good.length,
    underBudget: good.filter((m) => m.counted <= budget).length,
  };
}
