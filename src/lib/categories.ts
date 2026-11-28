export const CATEGORIES = [
  { id: 'staples', label: 'Cooking staples' },
  { id: 'snacks', label: 'Snacks & treats' },
  { id: 'nuts', label: 'Nuts, seeds & fruit' },
  { id: 'water', label: 'Water' },
  { id: 'eating-out', label: 'Eating out' },
  { id: 'transport', label: 'Transport' },
  { id: 'household', label: 'Gas & household' },
  { id: 'care', label: 'Personal care' },
  { id: 'study', label: 'Study & print' },
  { id: 'events', label: 'Events & social' },
  { id: 'rent', label: 'Rent & bills' },
  { id: 'other', label: 'Other' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

const LABELS = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.label]));

export const categoryLabel = (id: CategoryId): string => LABELS.get(id) ?? 'Other';
export const isCategoryId = (value: unknown): value is CategoryId =>
  typeof value === 'string' && LABELS.has(value);

/** Anything the rules do not recognise. For everyday shopping that is usually food. */
export const FALLBACK_CATEGORY: CategoryId = 'staples';

/** Lower-case, single-spaced item name used to group entries and remember choices. */
export function normalizeKey(name: string): string {
  return name.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Keyword rules for everyday purchases; the first match wins. "\brent\b" keeps
// "current kurkure" out of rent and "sponge(?! gourd)" keeps the vegetable out of household.
const RULES: ReadonlyArray<readonly [CategoryId, RegExp]> = [
  ['rent', /room fee|electricity|\brent\b/],
  ['transport', /\bbus\b|hiace|taxi|fuel|petrol/],
  ['water', /^jar$/],
  ['household', /gas cylinder|\bhit\b|sponge(?! gourd)|diaper/],
  ['care', /cetaphil|toothpaste|toothbrush|handwash|nivea|razar|razor|\beno\b|health|visk|vicks/],
  ['study', /print|pen |pen$|copy|refill/],
  ['eating-out', /momo|chowmin|chatpate|kolf|chicken|kabab|laughing/],
  ['snacks', /chauchau|hajmola|happydent|kitkat|chocolate|chololate|kurkure|spicy fish|2pm|topop|candy|biscuit|churpi/],
  ['events', /hult/],
  ['nuts', /peanut|kaju|almond|chia|pumpkin seed|okhar|walnut|flax|kismish|raisin|roasted chana|roasted corn|pappad|khoi|apple|banana|grape/],
];

export function ruleCategory(key: string): CategoryId {
  for (const [id, pattern] of RULES) if (pattern.test(key)) return id;
  return FALLBACK_CATEGORY;
}

/** A category the user picked for an item wins over the rules. */
export function resolveCategory(key: string, overrides: ReadonlyMap<string, CategoryId>): CategoryId {
  return overrides.get(key) ?? ruleCategory(key);
}

// The sheet's own Category column, used only when the rules fall through to the default.
const SHEET_HINTS: Readonly<Record<string, CategoryId>> = {
  room: 'rent',
  transport: 'transport',
  food: 'eating-out',
  snacks: 'snacks',
  personal: 'care',
};

export function importCategory(key: string, sheetCategory: string): CategoryId {
  const byRule = ruleCategory(key);
  if (byRule !== FALLBACK_CATEGORY) return byRule;
  return SHEET_HINTS[normalizeKey(sheetCategory)] ?? byRule;
}
