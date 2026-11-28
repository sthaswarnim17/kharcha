// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import axe from 'axe-core';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { CategoryId } from '../lib/categories';
import { addDays, localISO } from '../lib/dates';
import { db, type Entry } from '../lib/db';
import Insights from './Insights';
import { Today } from './Today';

// Renders the screens with a few months of sample data and checks them with axe-core.
// jsdom cannot compute colours, so colour contrast is covered by contrast.test.ts instead.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

beforeAll(async () => {
  const today = localISO();
  const entries: Entry[] = [];
  let n = 0;
  const add = (date: string, item: string, amount: number, category: CategoryId) =>
    entries.push({ id: `a${++n}`, date, item, key: item, amount, category, createdAt: n, updatedAt: n, source: 'app' });
  for (let d = 150; d >= 0; d -= 2) {
    const date = addDays(today, -d);
    add(date, 'eggs', 170, 'staples');
    if (d % 6 === 0) add(date, 'chauchau', 20, 'snacks');
  }
  add(addDays(today, -40), 'room fee', 9000, 'rent');
  await db.entries.bulkAdd(entries);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

async function render(node: ReactNode, ready: () => boolean) {
  host = document.createElement('main');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
  for (let i = 0; i < 50 && !ready(); i++) {
    await act(() => new Promise((r) => setTimeout(r, 20)));
  }
  expect(ready()).toBe(true);
}

const click = (el: Element | null | undefined) =>
  act(async () => {
    (el as HTMLElement).click();
  });

async function violations() {
  const result = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('accessibility with data', () => {
  it('Insights, with a day open and both tables shown', async () => {
    await render(<Insights />, () => !!document.querySelector('#month-summary'));
    await click(document.querySelector('[aria-label^="Previous month"]'));
    const day = [...document.querySelectorAll('button[aria-pressed="false"]')].find((b) =>
      /\d+ items?$/.test(b.getAttribute('aria-label') ?? ''),
    );
    await click(day);
    for (const toggle of [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Show as a table')) {
      await click(toggle);
    }
    expect(document.querySelectorAll('table')).toHaveLength(2);
    expect(await violations()).toEqual([]);
  });

  it('Today', async () => {
    await render(<Today />, () => !!document.querySelector('section[aria-label="Budget"]'));
    expect(await violations()).toEqual([]);
  });
});
