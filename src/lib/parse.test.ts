import { describe, expect, it } from 'vitest';
import { completeFragment, currentFragment, parseQuickAdd } from './parse';

const items = (input: string) => {
  const r = parseQuickAdd(input);
  if (!r.ok) throw new Error(`"${input}" failed: ${r.error}`);
  return r.items;
};
const error = (input: string) => {
  const r = parseQuickAdd(input);
  if (r.ok) throw new Error(`"${input}" should not parse`);
  return r.error;
};

describe('parseQuickAdd', () => {
  it('reads one item', () => {
    expect(items('eggs 170')).toEqual([{ item: 'eggs', amount: 170 }]);
  });

  it('reads several, split by commas or plus signs', () => {
    expect(items('eggs 170, jar 60')).toEqual([
      { item: 'eggs', amount: 170 },
      { item: 'jar', amount: 60 },
    ]);
    expect(items('eggs 170 + jar 60')).toHaveLength(2);
    expect(items('eggs 170,jar 60')).toHaveLength(2);
  });

  it('takes the last number as the amount', () => {
    expect(items('2pm 20')).toEqual([{ item: '2pm', amount: 20 }]);
    expect(items('electricity bill (10 units) 150')).toEqual([{ item: 'electricity bill (10 units)', amount: 150 }]);
    expect(items('170 eggs')).toEqual([{ item: 'eggs', amount: 170 }]);
  });

  it('ignores rupee words and marks', () => {
    for (const input of [
      'eggs Rs 170', 'eggs rs170', 'eggs 170rs', 'eggs 170/-', 'eggs Rs. 170',
      'eggs 170 rupees', 'Rs 170 eggs', 'eggs: 170', 'eggs-170', 'eggs रु १७०',
    ]) {
      expect(items(input), input).toEqual([{ item: 'eggs', amount: 170 }]);
    }
  });

  it('understands thousands', () => {
    expect(items('room fee 9k')).toEqual([{ item: 'room fee', amount: 9000 }]);
    expect(items('gas cylinder 1,950')).toEqual([{ item: 'gas cylinder', amount: 1950 }]);
    expect(items('rice 1,200, jar 60')).toEqual([
      { item: 'rice', amount: 1200 },
      { item: 'jar', amount: 60 },
    ]);
  });

  it('reads Devanagari digits and names', () => {
    expect(items('चाउचाउ २०')).toEqual([{ item: 'चाउचाउ', amount: 20 }]);
  });

  it('keeps decimals and the spelling as typed', () => {
    expect(items('  Momo   150.5 ')).toEqual([{ item: 'Momo', amount: 150.5 }]);
  });

  it('skips empty parts', () => {
    expect(items('eggs 170,, jar 60,')).toHaveLength(2);
  });

  it('says what is missing instead of guessing', () => {
    expect(error('eggs')).toContain('Add a price for “eggs”');
    expect(error('170')).toContain('What was Rs 170 for?');
    expect(error('eggs 0')).toContain('more than 0');
    expect(error('eggs 170, jar')).toContain('“jar”');
    expect(error('eggs 17000000')).toContain('typo');
    expect(parseQuickAdd('   ')).toEqual({ ok: false, error: '' });
  });
});

describe('autocomplete', () => {
  it('finds the part being typed', () => {
    expect(currentFragment('eggs 170, ch')).toMatchObject({ text: 'ch', hasAmount: false });
    expect(currentFragment('ch')).toMatchObject({ start: 0, text: 'ch' });
    expect(currentFragment('eggs 170')).toMatchObject({ hasAmount: true });
  });

  it('completes only that part', () => {
    const input = 'eggs 170, ch';
    expect(completeFragment(input, currentFragment(input).start, 'chauchau 20')).toBe('eggs 170, chauchau 20');
    expect(completeFragment('ch', 0, 'chauchau 20')).toBe('chauchau 20');
  });
});
