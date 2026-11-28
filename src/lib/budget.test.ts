import { describe, expect, it } from 'vitest';
import { periodOf, todayStatus, type BudgetSettings } from './budget';
import type { CategoryId } from './categories';
import type { Entry } from './db';

let n = 0;
const entry = (date: string, amount: number, category: CategoryId = 'staples'): Entry => ({
  id: `e${++n}`, date, item: 'x', key: 'x', amount, category, createdAt: n, updatedAt: n, source: 'app',
});
const AD: BudgetSettings = { budget: 8200, includeRent: false, monthMode: 'AD' };

describe('todayStatus', () => {
  it("splits what's left evenly over the days left, today included", () => {
    const s = todayStatus([entry('2026-11-02', 7280)], '2026-11-28', AD);
    expect(s.daysLeft).toBe(3);
    expect(s.share).toBeCloseTo(306.67, 2);
    expect(s.leftToday).toBeCloseTo(306.67, 2);
    expect(s.leftInPeriod).toBe(920);
  });

  it("subtracts today's spending from today's share only", () => {
    const s = todayStatus([entry('2026-11-02', 7280), entry('2026-11-28', 400)], '2026-11-28', AD);
    expect(s.share).toBeCloseTo(306.67, 2);
    expect(s.leftToday).toBeCloseTo(-93.33, 2);
    expect(s.leftInPeriod).toBe(520);
  });

  it('keeps rent outside the budget unless told otherwise', () => {
    const list = [entry('2026-11-01', 9000, 'rent'), entry('2026-11-02', 1000)];
    const apart = todayStatus(list, '2026-11-28', AD);
    expect(apart.outside).toBe(9000);
    expect(apart.leftInPeriod).toBe(7200);
    const inside = todayStatus(list, '2026-11-28', { ...AD, includeRent: true });
    expect(inside.outside).toBe(0);
    expect(inside.leftInPeriod).toBe(-1800);
  });

  it('ignores other months and never hands out a negative share', () => {
    const s = todayStatus([entry('2026-10-31', 5000), entry('2026-11-03', 9000)], '2026-11-28', AD);
    expect(s.spentOtherDays).toBe(9000);
    expect(s.share).toBe(0);
    expect(s.leftInPeriod).toBe(-800);
  });

  it('can follow BS months instead', () => {
    const s = todayStatus([], '2026-11-28', { ...AD, monthMode: 'BS' });
    expect(s.period).toMatchObject({ start: '2026-11-17', end: '2026-12-15', label: 'Mangsir 2083' });
    expect(s.daysLeft).toBe(18);
  });
});

describe('periodOf', () => {
  it('labels AD and BS months', () => {
    expect(periodOf('2026-02-10', 'AD')).toMatchObject({ start: '2026-02-01', end: '2026-02-28', label: 'February 2026' });
    expect(periodOf('2026-04-14', 'BS')).toMatchObject({ start: '2026-04-14', label: 'Baisakh 2083' });
  });
});
