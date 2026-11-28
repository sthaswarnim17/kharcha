import { describe, expect, it } from 'vitest';
import {
  addDays, bsMonthRange, dayLabel, daysBetween, formatBS, formatShort, fromBS, isISODate, toBS,
} from './dates';

describe('BS dates', () => {
  it('match known dates', () => {
    expect(toBS('2026-11-28')).toEqual({ year: 2083, month: 8, day: 12 });
    expect(formatBS('2026-11-28')).toBe('12 Mangsir 2083');
    expect(fromBS(2083, 1, 1)).toBe('2026-04-14'); // Nepali New Year 2083
    expect(fromBS(2082, 1, 1)).toBe('2025-04-14');
  });

  it('agree with a hand-made AD→BS table', () => {
    // The table's three mistyped rows (6–8 March) are left out.
    const rows: [string, string][] = [
      ['2026-02-21', '2082-11-09'], ['2026-02-24', '2082-11-12'], ['2026-02-25', '2082-11-13'],
      ['2026-02-26', '2082-11-14'], ['2026-02-27', '2082-11-15'], ['2026-02-28', '2082-11-16'],
      ['2026-03-01', '2082-11-17'], ['2026-03-03', '2082-11-19'], ['2026-03-04', '2082-11-20'],
      ['2026-03-11', '2082-11-27'], ['2026-03-13', '2082-11-29'], ['2026-03-14', '2082-11-30'],
      ['2026-03-15', '2082-12-01'], ['2026-03-16', '2082-12-02'], ['2026-03-17', '2082-12-03'],
      ['2026-03-18', '2082-12-04'], ['2026-03-19', '2082-12-05'], ['2026-03-21', '2082-12-07'],
      ['2026-03-22', '2082-12-08'], ['2026-03-26', '2082-12-12'], ['2026-03-27', '2082-12-13'],
      ['2026-03-28', '2082-12-14'], ['2026-03-29', '2082-12-15'], ['2026-03-30', '2082-12-16'],
      ['2026-03-31', '2082-12-17'], ['2026-04-01', '2082-12-18'], ['2026-04-02', '2082-12-19'],
      ['2026-04-03', '2082-12-20'],
    ];
    for (const [ad, bs] of rows) {
      const r = toBS(ad)!;
      expect(`${r.year}-${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`, ad).toBe(bs);
    }
  });

  it('give the AD range of a BS month', () => {
    expect(bsMonthRange(2083, 8)).toEqual({ start: '2026-11-17', end: '2026-12-15' }); // Mangsir
    expect(bsMonthRange(2082, 12)).toEqual({ start: '2026-03-15', end: '2026-04-13' }); // Chaitra
  });
});

describe('AD helpers', () => {
  it('do day arithmetic across months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-11-28', '2026-11-30')).toBe(2);
  });

  it('validate dates', () => {
    expect(isISODate('2026-02-28')).toBe(true);
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('28/11/2026')).toBe(false);
  });

  it('format days', () => {
    expect(formatShort('2026-11-28')).toBe('Sat 28 Nov');
    expect(dayLabel('2026-11-28', '2026-11-28')).toBe('Today');
    expect(dayLabel('2026-11-27', '2026-11-28')).toBe('Yesterday');
    expect(dayLabel('2026-11-26', '2026-11-28')).toBe('Thu 26 Nov');
  });
});
