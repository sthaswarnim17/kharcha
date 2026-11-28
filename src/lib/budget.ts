import type { Entry } from './db';
import {
  AD_MONTHS,
  BS_MONTHS,
  bsMonthRange,
  daysBetween,
  daysInADMonth,
  parseISO,
  toBS,
  toISO,
  type ISODate,
} from './dates';

export type MonthMode = 'AD' | 'BS';

export interface Period {
  start: ISODate;
  end: ISODate;
  /** "November 2026" or "Mangsir 2083" */
  label: string;
  /** Stable id for grouping, e.g. "AD-2026-11" or "BS-2083-08". */
  key: string;
}

export interface BudgetSettings {
  /** Monthly budget in rupees. */
  budget: number;
  /** When false, Rent & bills are tracked but kept outside the budget. */
  includeRent: boolean;
  monthMode: MonthMode;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The budget month containing `iso`: an AD calendar month, or a BS month (1st to last day). */
export function periodOf(iso: ISODate, mode: MonthMode): Period {
  if (mode === 'BS') {
    const bs = toBS(iso);
    const range = bs && bsMonthRange(bs.year, bs.month);
    if (bs && range) {
      return { ...range, label: `${BS_MONTHS[bs.month - 1]} ${bs.year}`, key: `BS-${bs.year}-${pad(bs.month)}` };
    }
  }
  const { y, m } = parseISO(iso);
  return {
    start: toISO(y, m, 1),
    end: toISO(y, m, daysInADMonth(y, m)),
    label: `${AD_MONTHS[m - 1]} ${y}`,
    key: `AD-${y}-${pad(m)}`,
  };
}

export const countsTowardBudget = (e: Pick<Entry, 'category'>, s: Pick<BudgetSettings, 'includeRent'>) =>
  s.includeRent || e.category !== 'rent';

export interface TodayStatus {
  period: Period;
  budget: number;
  /** Counted toward the budget, spent today. */
  spentToday: number;
  /** Counted toward the budget, spent on the period's other days. */
  spentOtherDays: number;
  /** Rent & bills this period while they are kept outside the budget. */
  outside: number;
  /** Days left in the period, today included. */
  daysLeft: number;
  /** Today's even share of what was left of the budget this morning. */
  share: number;
  /** share − spentToday. Negative means over today's share. */
  leftToday: number;
  /** budget − everything counted this period. Negative means over budget. */
  leftInPeriod: number;
}

export function todayStatus(entries: readonly Entry[], today: ISODate, s: BudgetSettings): TodayStatus {
  const period = periodOf(today, s.monthMode);
  let spentToday = 0;
  let spentOtherDays = 0;
  let outside = 0;
  for (const e of entries) {
    if (e.date < period.start || e.date > period.end) continue;
    if (!countsTowardBudget(e, s)) outside += e.amount;
    else if (e.date === today) spentToday += e.amount;
    else spentOtherDays += e.amount;
  }
  const daysLeft = daysBetween(today, period.end) + 1;
  const share = Math.max(0, s.budget - spentOtherDays) / daysLeft;
  return {
    period,
    budget: s.budget,
    spentToday,
    spentOtherDays,
    outside,
    daysLeft,
    share,
    leftToday: share - spentToday,
    leftInPeriod: s.budget - spentOtherDays - spentToday,
  };
}
