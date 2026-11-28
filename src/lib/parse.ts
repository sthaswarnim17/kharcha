/** One thing bought, as typed into the quick-add box. */
export interface ParsedItem {
  item: string;
  amount: number;
}

export type ParseResult = { ok: true; items: ParsedItem[] } | { ok: false; error: string };

const MAX_AMOUNT = 1_000_000;

// Items are separated by "+", ";", new lines or commas. A comma inside a number such as 1,200
// is a thousands separator, so it does not split.
const SEPARATOR = /[+;\n]|,(?!\d{3}(?!\d))/;
const AMOUNT = /^(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)k?$/i;
const CURRENCY_WORD = /^(?:rs|npr|rupees?|rupiya|rupaiya|रु|रू)\.?$/i;
const EDGE_PUNCTUATION = /^[\s\-–—:=@,.]+|[\s\-–—:=@,.]+$/g;

const toAsciiDigits = (s: string) => s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966));

export function splitSegments(input: string): string[] {
  return toAsciiDigits(input)
    .split(SEPARATOR)
    .map((s) => s.trim())
    .filter(Boolean);
}

function tokens(segment: string): string[] {
  return segment
    .replace(/(\d)\s*\/-/g, '$1') // "170/-"
    .replace(/([^\s\d])[-–:=@]+(?=\d)/g, '$1 ') // "eggs-170", "eggs:170"
    .replace(/(\d)(?=(?:rs|npr|rupees?)\.?(?![a-z]))/gi, '$1 ') // "170rs"
    .split(/\s+/)
    .map((t) => t.replace(/^(?:rs|npr|रु|रू)\.?(?=\d)/i, '')) // "Rs170"
    .filter((t) => t !== '' && !CURRENCY_WORD.test(t));
}

function toAmount(token: string): number {
  const thousands = /k$/i.test(token);
  const n = Number(token.replace(/k$/i, '').replace(/,/g, ''));
  return Math.round((thousands ? n * 1000 : n) * 100) / 100;
}

/** "eggs 170" → { item: "eggs", amount: 170 }. The last number in the text is the amount. */
export function parseSegment(segment: string): { ok: true; item: ParsedItem } | { ok: false; error: string } {
  const ts = tokens(toAsciiDigits(segment));
  let at = -1;
  for (let i = ts.length - 1; i >= 0; i--) {
    if (AMOUNT.test(ts[i])) {
      at = i;
      break;
    }
  }
  const name = ts
    .filter((_, i) => i !== at)
    .join(' ')
    .replace(EDGE_PUNCTUATION, '');

  if (at === -1) {
    return { ok: false, error: `Add a price for “${name || segment.trim()}”, like “${name || 'eggs'} 170”.` };
  }
  const amount = toAmount(ts[at]);
  if (!name) return { ok: false, error: `What was Rs ${ts[at]} for? Type it like “eggs ${ts[at]}”.` };
  if (!(amount > 0)) return { ok: false, error: `The amount for “${name}” has to be more than 0.` };
  if (amount > MAX_AMOUNT) return { ok: false, error: `Rs ${ts[at]} for “${name}” looks like a typo. Check the amount.` };
  return { ok: true, item: { item: name, amount } };
}

/** Parses "eggs 170, jar 60". Nothing is added unless every part is readable. */
export function parseQuickAdd(input: string): ParseResult {
  const segments = splitSegments(input);
  if (segments.length === 0) return { ok: false, error: '' };
  const items: ParsedItem[] = [];
  for (const segment of segments) {
    const result = parseSegment(segment);
    if (!result.ok) return result;
    items.push(result.item);
  }
  return { ok: true, items };
}

/** The text after the last separator, which autocomplete works on. */
export function currentFragment(input: string): { start: number; text: string; hasAmount: boolean } {
  const re = new RegExp(SEPARATOR.source, 'g');
  let start = 0;
  for (let m = re.exec(input); m; m = re.exec(input)) start = m.index + m[0].length;
  const text = input.slice(start).trim();
  return { start, text, hasAmount: tokens(toAsciiDigits(text)).some((t) => AMOUNT.test(t)) };
}

/** Replaces the fragment that starts at `start` with `completion`. */
export function completeFragment(input: string, start: number, completion: string): string {
  const head = input.slice(0, start).replace(/\s+$/, '');
  return head ? `${head} ${completion}` : completion;
}
