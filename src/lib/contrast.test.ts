import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reads the colour tokens straight from index.css and checks every text/background pair the
// app uses against WCAG AA: 4.5:1 for text, 3:1 for borders and focus rings.

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

function tokens(selector: string): Record<string, [number, number, number]> {
  const body = css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  const out: Record<string, [number, number, number]> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/g)) {
    out[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  }
  return out;
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)) as [number, number, number];
}

function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const ratio = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [luminance(hslToRgb(a)), luminance(hslToRgb(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const hex = (t: [number, number, number]) =>
  `#${hslToRgb(t).map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;

const TEXT: [string, string][] = [
  ['foreground', 'background'],
  ['foreground', 'card'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'card'],
  ['primary', 'background'],
  ['primary-foreground', 'primary'],
  ['over-foreground', 'over'],
  ['background', 'foreground'], // the toast is drawn inverted
];
const UI: [string, string][] = [
  ['input', 'background'],
  ['input', 'card'],
  ['ring', 'background'],
  ['primary', 'border'], // the month progress bar
];

describe.each([
  ['light', ':root', { background: '#F4EFE3', foreground: '#172A46', primary: '#2F5D50', over: '#722F37', input: '#8C7A55' }],
  ['dark', '.dark', { background: '#172A46', foreground: '#F4EFE3', primary: '#D8C7A3', over: '#722F37' }],
] as const)('%s theme', (_name, selector, palette) => {
  const t = tokens(selector);

  it('uses the supplied palette colours', () => {
    for (const [token, expected] of Object.entries(palette)) expect(hex(t[token]), token).toBe(expected);
  });

  it.each(TEXT)('%s text on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(UI)('%s against %s is at least 3:1', (fg, bg) => {
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(3);
  });
});

it('prints the ratios (for the record)', () => {
  const rows = [':root', '.dark'].flatMap((sel) => {
    const t = tokens(sel);
    return [...TEXT, ...UI].map(([fg, bg]) => `${sel.padEnd(5)} ${fg.padEnd(18)} on ${bg.padEnd(10)} ${ratio(t[fg], t[bg]).toFixed(2)}:1`);
  });
  console.log(rows.join('\n'));
  expect(rows.length).toBeGreaterThan(0);
});
