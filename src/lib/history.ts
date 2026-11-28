import { countsTowardBudget, periodOf, type BudgetSettings, type Period } from './budget';
import type { ISODate } from './dates';
import type { Entry } from './db';
import { byNewest } from './hooks';

export interface DayGroup {
  date: ISODate;
  total: number;
  entries: Entry[];
}

export interface MonthGroup {
  period: Period;
  /** Counted toward the budget. */
  counted: number;
  /** Rent & bills while they are kept outside the budget. */
  outside: number;
  days: DayGroup[];
}

/** Newest first: budget months, then days, then entries. */
export function groupByMonth(entries: readonly Entry[], s: BudgetSettings): MonthGroup[] {
  const months: MonthGroup[] = [];
  let month: MonthGroup | undefined;
  let day: DayGroup | undefined;
  for (const e of [...entries].sort(byNewest)) {
    if (!month || e.date < month.period.start) {
      month = { period: periodOf(e.date, s.monthMode), counted: 0, outside: 0, days: [] };
      months.push(month);
      day = undefined;
    }
    if (!day || day.date !== e.date) {
      day = { date: e.date, total: 0, entries: [] };
      month.days.push(day);
    }
    day.entries.push(e);
    day.total += e.amount;
    if (countsTowardBudget(e, s)) month.counted += e.amount;
    else month.outside += e.amount;
  }
  return months;
}
