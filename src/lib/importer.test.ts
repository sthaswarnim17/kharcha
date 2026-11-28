// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeXlsx } from '../test/makeXlsx';
import { addEntries, saveEdit } from './actions';
import { db } from './db';
import { backupJSON, commitImport, previewBackup, previewWorkbook } from './importer';

const workbook = makeXlsx([
  {
    name: 'EXPENSE_LOG',
    rows: [
      ['Date', 'Item', 'Category', 'Amount'],
      [{ date: '2026-02-21' }, 'eggs', 'Groceries', 170],
      [{ date: '2026-02-21' }, 'jar', 'Groceries', 60],
      [{ date: '2026-02-21' }, 'jar', 'Groceries', 60], // a second identical jar the same day
      [{ date: '2026-03-01' }, 'room fee', 'Room', 9000],
    ],
  },
]);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('Excel import', () => {
  it('previews, imports, and adds nothing the second time', async () => {
    const first = await previewWorkbook('FINANCE.xlsx', workbook);
    expect(first).toMatchObject({ kind: 'xlsx', sheetName: 'EXPENSE_LOG', first: '2026-02-21', last: '2026-03-01', total: 9290 });
    expect(first.fresh).toHaveLength(4);
    expect(first.byCategory[0]).toEqual({ category: 'rent', amount: 9000, count: 1 });
    expect(await commitImport(first)).toBe(4);

    const again = await previewWorkbook('FINANCE.xlsx', workbook);
    expect(again.fresh).toHaveLength(0);
    expect(await commitImport(again)).toBe(0);
    expect(await db.entries.count()).toBe(4);
  });

  it('files rows under categories the user has corrected', async () => {
    const [a] = await addEntries([{ item: 'eggs', amount: 170 }], '2026-11-28');
    await saveEdit(a, { item: 'eggs', amount: 170, date: a.date, category: 'other' }, false);
    const preview = await previewWorkbook('FINANCE.xlsx', workbook);
    expect(preview.entries.find((e) => e.key === 'eggs')!.category).toBe('other');
    expect(preview.entries.find((e) => e.key === 'jar')!.category).toBe('water');
  });

  it('keeps edits made in the app when the sheet is imported again', async () => {
    await commitImport(await previewWorkbook('FINANCE.xlsx', workbook));
    const eggs = (await db.entries.where('key').equals('eggs').first())!;
    await saveEdit(eggs, { item: 'eggs', amount: 180, date: eggs.date, category: 'other' }, false);
    await commitImport(await previewWorkbook('FINANCE.xlsx', workbook));
    expect((await db.entries.get(eggs.id))!.amount).toBe(180);
  });
});

describe('categories the user corrects', () => {
  it('are remembered for new entries and can be applied to old ones', async () => {
    const [a] = await addEntries([{ item: 'Kurkure', amount: 20 }], '2026-11-27');
    await addEntries([{ item: 'kurkure', amount: 20 }], '2026-11-28');
    expect(a.category).toBe('snacks');
    const { remembered, others } = await saveEdit(a, { item: 'Kurkure', amount: 20, date: a.date, category: 'other' }, true);
    expect(remembered).toBe(true);
    expect(others).toBe(1);
    const [next] = await addEntries([{ item: 'kurkure', amount: 25 }], '2026-11-29');
    expect(next.category).toBe('other');
  });
});

describe('backups', () => {
  it('restore entries, remembered categories and settings', async () => {
    const [e] = await addEntries([{ item: 'eggs', amount: 170 }, { item: 'jar', amount: 60 }], '2026-11-28');
    await saveEdit(e, { item: 'eggs', amount: 170, date: e.date, category: 'other' }, false);
    await db.settings.put({ id: '#budget', value: 9000 });
    const json = await backupJSON();

    await Promise.all(db.tables.map((t) => t.clear()));
    const preview = await previewBackup('kharcha-backup.json', new TextEncoder().encode(json));
    expect(preview.fresh).toHaveLength(2);
    expect(await commitImport(preview)).toBe(2);
    expect((await db.overrides.toArray()).map((o) => [o.key, o.category])).toEqual([['eggs', 'other']]);
    expect((await db.settings.get('#budget'))!.value).toBe(9000);
  });

  it('refuse other JSON', async () => {
    await expect(previewBackup('x.json', new TextEncoder().encode('{"hello":1}'))).rejects.toThrow('not a Kharcha backup');
  });
});
