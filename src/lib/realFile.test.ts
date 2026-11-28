// @vitest-environment jsdom
//
// Checks the importer against your own workbook, which never enters this repo. Skipped unless
// KHARCHA_XLSX points at the file. KHARCHA_EXPECT='{"rows":…,"total":…}' also asserts the counts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rowsFromWorkbook } from './importer';
import { readWorkbook } from './xlsx';

const path = process.env.KHARCHA_XLSX;

describe.skipIf(!path)('your own workbook', () => {
  it('reads every entry', () => {
    const { sheetName, rows, skipped } = rowsFromWorkbook(readWorkbook(new Uint8Array(readFileSync(path!))));
    const total = rows.reduce((sum, r) => sum + r.amount, 0);
    const dates = rows.map((r) => r.date).sort();
    const byCategory: Record<string, number> = {};
    for (const r of rows) byCategory[r.category] = (byCategory[r.category] ?? 0) + r.amount;
    console.log(JSON.stringify({ sheetName, rows: rows.length, skipped, total, first: dates[0], last: dates.at(-1), byCategory }));

    expect(rows.length).toBeGreaterThan(0);
    const want = process.env.KHARCHA_EXPECT ? (JSON.parse(process.env.KHARCHA_EXPECT) as Record<string, number>) : {};
    if (want.rows !== undefined) expect(rows.length).toBe(want.rows);
    if (want.total !== undefined) expect(total).toBeCloseTo(want.total, 2);
    if (want.skipped !== undefined) expect(skipped).toBe(want.skipped);
  });
});
