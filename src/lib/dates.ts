import DateConverter from '@remotemerge/nepali-date-converter';

/** A Gregorian (AD) calendar date, 'YYYY-MM-DD', in the device's local time zone. */
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;

export function toISO(y: number, m: number, d: number): ISODate {
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Today's date (or the date of `at`) on the device's clock. */
export function localISO(at: Date = new Date()): ISODate {
  return toISO(at.getFullYear(), at.getMonth() + 1, at.getDate());
}

export function parseISO(iso: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { y, m, d } = parseISO(value);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// Day arithmetic runs in UTC so daylight-saving shifts can never move a date.
const utcMs = (iso: ISODate) => {
  const { y, m, d } = parseISO(iso);
  return Date.UTC(y, m - 1, d);
};

export function addDays(iso: ISODate, n: number): ISODate {
  const t = new Date(utcMs(iso) + n * DAY_MS);
  return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Whole days from `a` to `b`; positive when `b` is later. */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((utcMs(b) - utcMs(a)) / DAY_MS);
}

export function daysInADMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const AD_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const BS_MONTHS = [
  'Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj',
  'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
];

export interface BSDate {
  year: number;
  month: number; // 1–12, Baisakh = 1
  day: number;
}

const bsCache = new Map<ISODate, BSDate | null>();

/** The Bikram Sambat date for an AD date, or null outside the converter's range (1918–2043 AD). */
export function toBS(iso: ISODate): BSDate | null {
  let hit = bsCache.get(iso);
  if (hit === undefined) {
    try {
      const r = new DateConverter(iso).toBs();
      hit = { year: r.year, month: r.month, day: r.date };
    } catch {
      hit = null;
    }
    bsCache.set(iso, hit);
  }
  return hit;
}

/** The AD date of a BS date, or null if that BS date does not exist or is out of range. */
export function fromBS(year: number, month: number, day: number): ISODate | null {
  try {
    const r = new DateConverter(toISO(year, month, day)).toAd();
    return toISO(r.year, r.month, r.date);
  } catch {
    return null;
  }
}

/** First and last AD dates of a BS month (BS months run 29–32 days). */
export function bsMonthRange(year: number, month: number): { start: ISODate; end: ISODate } | null {
  const start = fromBS(year, month, 1);
  if (!start) return null;
  const next = month === 12 ? fromBS(year + 1, 1, 1) : fromBS(year, month + 1, 1);
  if (next) return { start, end: addDays(next, -1) };
  for (let d = 32; d >= 29; d--) {
    const end = fromBS(year, month, d);
    if (end) return { start, end };
  }
  return null;
}

const weekday = (iso: ISODate) => new Date(utcMs(iso)).getUTCDay();

/** "Sat 28 Nov" */
export function formatShort(iso: ISODate): string {
  const { m, d } = parseISO(iso);
  return `${WEEKDAYS[weekday(iso)].slice(0, 3)} ${d} ${AD_MONTHS[m - 1].slice(0, 3)}`;
}

/** "Saturday 28 November" (the year is added when it is not `currentYear`). */
export function formatLong(iso: ISODate, currentYear?: number): string {
  const { y, m, d } = parseISO(iso);
  const base = `${WEEKDAYS[weekday(iso)]} ${d} ${AD_MONTHS[m - 1]}`;
  return currentYear === undefined || currentYear === y ? base : `${base} ${y}`;
}

/** "21 Feb 2026" */
export function formatDate(iso: ISODate): string {
  const { y, m, d } = parseISO(iso);
  return `${d} ${AD_MONTHS[m - 1].slice(0, 3)} ${y}`;
}

/** "12 Mangsir 2083", or "12 Mangsir" without the year. Empty when out of range. */
export function formatBS(iso: ISODate, withYear = true): string {
  const bs = toBS(iso);
  if (!bs) return '';
  const base = `${bs.day} ${BS_MONTHS[bs.month - 1]}`;
  return withYear ? `${base} ${bs.year}` : base;
}

/** "Today", "Yesterday", or "Thu 26 Nov". */
export function dayLabel(iso: ISODate, today: ISODate): string {
  const diff = daysBetween(today, iso);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return formatShort(iso);
}
