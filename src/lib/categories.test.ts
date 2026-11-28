import { describe, expect, it } from 'vitest';
import { importCategory, normalizeKey, resolveCategory, ruleCategory, type CategoryId } from './categories';

describe('ruleCategory', () => {
  it.each<[string, CategoryId]>([
    ['room fee', 'rent'],
    ['Electricity bill (10 units)', 'rent'],
    ['current kurkure', 'snacks'],
    ['bus', 'transport'],
    ['hiace', 'transport'],
    ['jar', 'water'],
    ['jar lid', 'staples'],
    ['gas cylinder', 'household'],
    ['sponge', 'household'],
    ['sponge gourd', 'staples'],
    ['handwash', 'care'],
    ['python report print', 'study'],
    ['chicken momo', 'eating-out'],
    ['chauchau', 'snacks'],
    ['hajmola', 'snacks'],
    ['hult night', 'events'],
    ['peanuts', 'nuts'],
    ['eggs', 'staples'],
    ['  Potatoes ', 'staples'],
  ])('%s → %s', (item, expected) => {
    expect(ruleCategory(normalizeKey(item))).toBe(expected);
  });
});

describe('resolveCategory', () => {
  it('lets a remembered choice beat the rules', () => {
    const overrides = new Map<string, CategoryId>([['eggs', 'other']]);
    expect(resolveCategory('eggs', overrides)).toBe('other');
    expect(resolveCategory('jar', overrides)).toBe('water');
  });
});

describe('importCategory', () => {
  it('uses the sheet category only when the rules do not know the item', () => {
    expect(importCategory('room', 'Room')).toBe('rent');
    expect(importCategory('thukpa', 'Food')).toBe('eating-out');
    expect(importCategory('bus', 'Groceries')).toBe('transport');
    expect(importCategory('eggs', 'Groceries')).toBe('staples');
  });
});
