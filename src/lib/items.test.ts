import { describe, expect, it } from 'vitest';
import type { CategoryId } from './categories';
import type { Entry } from './db';
import { itemStats, quickPicks, suggestions } from './items';

let n = 0;
const entry = (date: string, item: string, amount: number, category: CategoryId = 'staples'): Entry => ({
  id: `e${++n}`, date, item, key: item.toLowerCase(), amount, category, createdAt: n, updatedAt: n, source: 'app',
});

const history = [
  entry('2026-09-01', 'eggs', 160),
  entry('2026-11-20', 'Eggs', 170),
  entry('2026-11-25', 'jar', 60, 'water'),
  entry('2026-11-26', 'jar', 60, 'water'),
  entry('2026-11-27', 'jar', 60, 'water'),
  entry('2026-06-01', 'chia seeds', 150, 'nuts'),
  entry('2026-11-01', 'room fee', 9000, 'rent'),
  entry('2026-11-27', 'chauchau', 20, 'snacks'),
];

describe('itemStats', () => {
  it('remembers the latest price and spelling', () => {
    const eggs = itemStats(history, '2026-11-28').get('eggs')!;
    expect(eggs).toMatchObject({ name: 'Eggs', lastAmount: 170, count: 2 });
  });
});

describe('quickPicks', () => {
  it('ranks frequent, recent items first and never offers rent', () => {
    const picks = quickPicks(itemStats(history, '2026-11-28')).map((s) => s.key);
    expect(picks[0]).toBe('jar');
    expect(picks).not.toContain('room fee');
    expect(picks.indexOf('chia seeds')).toBe(picks.length - 1);
  });
});

describe('suggestions', () => {
  it('matches the start of the name or of any word in it', () => {
    const stats = itemStats(history, '2026-11-28');
    expect(suggestions(stats, 'ch').map((s) => s.key)).toEqual(['chauchau', 'chia seeds']);
    expect(suggestions(stats, 'seed').map((s) => s.key)).toEqual(['chia seeds']);
    expect(suggestions(stats, '')).toEqual([]);
  });
});
