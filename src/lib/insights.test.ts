import { describe, expect, it } from 'vitest';
import type { BudgetSettings } from './budget';
import type { CategoryId } from './categories';
import { addDays } from './dates';
import type { Entry } from './db';
import {
  dayStats, extras, median, monthStats, overall, projectedTotal, topItems, usualFor,
} from './insights';

let n = 0;
const entry = (date: string, item: string, amount: number, category: CategoryId = 'staples'): Entry => ({
  id: `e${++n}`, date, item, key: item.toLowerCase(), amount, category, createdAt: n, updatedAt: n, source: 'app',
});
const S: BudgetSettings = { budget: 8200, includeRent: false, monthMode: 'AD' };

/** One entry every `every` days from `from` to `to`, inclusive. */
function daily(from: string, to: string, amount: number, every = 1, item = 'eggs', category: CategoryId = 'staples') {
  const out: Entry[] = [];
  for (let d = from; d <= to; d = addDays(d, every)) out.push(entry(d, item, amount, category));
  return out;
}

const history = [
  ...daily('2026-02-21', '2026-02-28', 200), // logging starts mid-month
  ...daily('2026-03-01', '2026-03-31', 200, 2), // every other day: 16 × 200
  ...daily('2026-04-01', '2026-04-30', 250, 2), // 15 × 250
  ...daily('2026-05-01', '2026-05-31', 300, 2), // 16 × 300
  entry('2026-05-01', 'room fee', 9000, 'rent'),
  ...daily('2026-06-01', '2026-06-02', 100), // then a long gap
  ...daily('2026-06-25', '2026-06-28', 100),
  ...daily('2026-07-01', '2026-07-10', 100), // logged until the 10th of a running month
];
const TODAY = '2026-07-10';

describe('monthStats', () => {
  const months = monthStats(history, S, TODAY);
  const byKey = Object.fromEntries(months.map((m) => [m.period.key, m]));

  it('runs from the first entry’s month to today’s', () => {
    expect(months.map((m) => m.period.key)).toEqual(['AD-2026-02', 'AD-2026-03', 'AD-2026-04', 'AD-2026-05', 'AD-2026-06', 'AD-2026-07']);
  });

  it('does not count the month logging started in as complete', () => {
    expect(byKey['AD-2026-02']).toMatchObject({ complete: false, daysElapsed: 8, daysLogged: 8, longestGap: 0 });
  });

  it('treats every-other-day logging as well logged', () => {
    expect(byKey['AD-2026-03']).toMatchObject({ complete: true, wellLogged: true, counted: 3200, longestGap: 1 });
  });

  it('keeps rent outside the budget', () => {
    expect(byKey['AD-2026-05']).toMatchObject({ counted: 4800, outside: 9000 });
    expect(byKey['AD-2026-05'].byCategory.get('rent')).toBe(9000);
  });

  it('flags a month with a long gap', () => {
    expect(byKey['AD-2026-06']).toMatchObject({ wellLogged: false, longestGap: 22, daysLogged: 6 });
  });

  it('knows which month is still running', () => {
    expect(byKey['AD-2026-07']).toMatchObject({ inProgress: true, complete: false, daysElapsed: 10, daysInPeriod: 31 });
  });
});

describe('usual month', () => {
  const months = monthStats(history, S, TODAY);

  it('is the median of earlier full, well-logged months', () => {
    expect(usualFor(months, 4)).toMatchObject({ total: 3750, basedOn: 3 }); // Mar 3200, Apr 3750, May 4800
    expect(usualFor(months, 1)).toBeNull(); // nothing to compare with yet
  });

  it('is scaled to how far a running month has got', () => {
    const u = usualFor(months, 5)!;
    expect(u.total).toBeCloseTo((3750 * 10) / 31, 5);
  });

  it('projects a well-logged running month', () => {
    expect(projectedTotal(months[5])).toBeCloseTo((1000 / 10) * 31, 5);
    expect(projectedTotal(months[3])).toBeNull();
  });
});

describe('extras and top items', () => {
  it('sums the optional buys and projects a year of them', () => {
    const m = monthStats(
      [...daily('2026-03-01', '2026-03-31', 300, 2), ...daily('2026-03-01', '2026-03-31', 20, 1, 'chauchau', 'snacks')],
      S,
      '2026-04-15',
    )[0];
    const x = extras(m)!;
    expect(x).toMatchObject({ count: 31, total: 620 });
    expect(x.perYear).toBeCloseTo((620 / 31) * 365, 5);
    expect(x.top[0]).toMatchObject({ name: 'chauchau', count: 31 });
  });

  it('ranks items by total or by count', () => {
    const es = [entry('2026-03-01', 'jar', 60), entry('2026-03-02', 'jar', 60), entry('2026-03-03', 'rice', 900)];
    expect(topItems(es).map((t) => t.key)).toEqual(['rice', 'jar']);
    expect(topItems(es, 5, 'count').map((t) => t.key)).toEqual(['jar', 'rice']);
  });
});

describe('day stats and overall', () => {
  it('totals each day and keeps rent apart', () => {
    const m = monthStats(history, S, TODAY)[3];
    const may1 = dayStats(m, S).get('2026-05-01')!;
    expect(may1).toMatchObject({ counted: 300, outside: 9000 });
    expect(may1.entries).toHaveLength(2);
  });

  it('averages per day across full, well-logged months only', () => {
    const months = monthStats(history, S, TODAY);
    const o = overall(history, months, 4000)!;
    expect(o).toMatchObject({ first: '2026-02-21', fullMonths: 3, underBudget: 2 });
    expect(o.perDay).toBeCloseTo((3200 + 3750 + 4800) / (31 + 30 + 31), 5);
  });

  it('takes the middle value as the median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});
