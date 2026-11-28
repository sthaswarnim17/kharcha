// @vitest-environment jsdom
//
// Checks the importer against your own workbook, which never enters this repo. Skipped unless
// KHARCHA_XLSX points at the file. KHARCHA_EXPECT='{"rows":…,"total":…}' also asserts the counts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { localISO } from './dates';
import type { Entry } from './db';
import { rowsFromWorkbook } from './importer';
import { extras, monthStats, overall, topItems, usualFor } from './insights';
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

  it('gives sensible insights', () => {
    const { rows } = rowsFromWorkbook(readWorkbook(new Uint8Array(readFileSync(path!))));
    const entries: Entry[] = rows.map((r, i) => ({ ...r, id: `r${i}`, createdAt: i, updatedAt: i, source: 'xlsx' }));
    const today = process.env.KHARCHA_TODAY ?? localISO();
    const settings = { budget: 8200, includeRent: false, monthMode: 'AD' as const };
    const months = monthStats(entries, settings, today);
    for (const [i, m] of months.entries()) {
      const u = usualFor(months, i);
      console.log(
        `${m.period.key} counted ${Math.round(m.counted)} outside ${m.outside} logged ${m.daysLogged}/${m.daysElapsed}`,
        `gap ${m.longestGap} complete ${m.complete} well ${m.wellLogged} usual ${u ? Math.round(u.total) : '-'}`,
      );
    }
    const o = overall(entries, months, settings.budget)!;
    console.log(JSON.stringify({ ...o, perDay: o.perDay && Math.round(o.perDay) }));
    console.log('top items all time', JSON.stringify(topItems(entries.filter((e) => e.category !== 'rent'), 5).map((t) => `${t.name}×${t.count}=${t.total}`)));
    const sep = months.find((m) => m.period.key.endsWith('-09'));
    if (sep) console.log('extras Sep', JSON.stringify({ ...extras(sep), top: extras(sep)?.top.map((t) => `${t.name}×${t.count}`) }));
    expect(months.length).toBeGreaterThan(0);
  });
});
