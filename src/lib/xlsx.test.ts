// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { makeXlsx } from '../test/makeXlsx';
import { rowsFromWorkbook } from './importer';
import { NotAWorkbookError, readWorkbook, serialToISO } from './xlsx';

// Shaped like FINANCE.xlsx: header row, formula columns, a stray formula-only row and an #N/A.
const sheet = {
  name: 'EXPENSE_LOG',
  rows: [
    ['Date', 'Item', 'Category', 'Amount', 'Type', 'Daily Total', 'Month'],
    [{ date: '2026-02-21' }, 'Eggs', 'Groceries', 170, 'Variable', { formula: 'SUMIF(A:A,A2,D:D)', value: 230 }, { formula: 'TEXT(A2,"YYYY-MM")', value: 0 }],
    [{ date: '2026-02-21' }, 'jar', 'Groceries', 60, 'Variable', { formula: 'SUMIF(A:A,A3,D:D)', value: 230 }],
    [{ date: '2026-03-01' }, 'room fee(11unit)', 'Room', 9000, 'Variable'],
    [null, null, null, null, null, { formula: 'SUMIF(A:A,A5,D:D)', value: 0 }],
    [{ date: '2026-03-02' }, 'chauchau', 'Groceries', { error: '#N/A' }],
    [{ date: '2026-03-02' }, { inline: 'momo & kabab' }, 'Food', 250],
    [{ date: '2026-03-03' }, { rich: ['hult ', 'night'] }, 'Personal', 500],
  ],
};

describe('readWorkbook', () => {
  it('reads values, shared, inline and rich strings, and cached formula results', () => {
    const wb = readWorkbook(makeXlsx([sheet, { name: 'DATE_CONVERSION', rows: [['AD Date', 'BS Date']] }]));
    expect(wb.sheets.map((s) => s.name)).toEqual(['EXPENSE_LOG', 'DATE_CONVERSION']);
    const rows = wb.sheets[0].rows;
    expect(rows[0]).toEqual(['Date', 'Item', 'Category', 'Amount', 'Type', 'Daily Total', 'Month']);
    expect(serialToISO(rows[1][0] as number)).toBe('2026-02-21');
    expect(rows[1][5]).toBe(230);
    expect(rows[5][3]).toBeNull(); // #N/A
    expect(rows[6][1]).toBe('momo & kabab');
    expect(rows[7][1]).toBe('hult night'); // phonetic run dropped
  });

  it('handles 1904-based workbooks', () => {
    const wb = readWorkbook(makeXlsx([{ name: 'S', rows: [[{ date: '2026-11-28' }]] }], { date1904: true }));
    expect(wb.date1904).toBe(true);
    expect(serialToISO(wb.sheets[0].rows[0][0] as number, true)).toBe('2026-11-28');
  });

  it('refuses files that are not workbooks', () => {
    expect(() => readWorkbook(new TextEncoder().encode('date,item,amount'))).toThrow(NotAWorkbookError);
  });
});

describe('rowsFromWorkbook', () => {
  it('keeps real entries, counts unreadable ones and sorts them into categories', () => {
    const { sheetName, rows, skipped } = rowsFromWorkbook(readWorkbook(makeXlsx([sheet])));
    expect(sheetName).toBe('EXPENSE_LOG');
    expect(skipped).toBe(1); // the #N/A amount; the formula-only row is not an entry at all
    expect(rows.map((r) => [r.date, r.item, r.amount, r.category])).toEqual([
      ['2026-02-21', 'Eggs', 170, 'staples'],
      ['2026-02-21', 'jar', 60, 'water'],
      ['2026-03-01', 'room fee(11unit)', 9000, 'rent'],
      ['2026-03-02', 'momo & kabab', 250, 'eating-out'],
      ['2026-03-03', 'hult night', 500, 'events'],
    ]);
  });

  it('finds the table on any sheet by its headers', () => {
    const wb = readWorkbook(makeXlsx([
      { name: 'Notes', rows: [['nothing here']] },
      { name: 'Log', rows: [[null], ['date', 'Particulars', 'Price'], ['2026-11-28', 'eggs', '170']] },
    ]));
    expect(rowsFromWorkbook(wb).rows).toMatchObject([{ date: '2026-11-28', item: 'eggs', amount: 170 }]);
  });

  it('explains when no expense table exists', () => {
    expect(() => rowsFromWorkbook(readWorkbook(makeXlsx([{ name: 'S', rows: [['a', 'b']] }])))).toThrow(
      'No sheet with Date, Item and Amount columns',
    );
  });
});
