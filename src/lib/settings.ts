import { db, type SettingRow } from './db';
import type { BudgetSettings } from './budget';

export type Settings = BudgetSettings;

/** Defaults until changed in Settings: the monthly budget, rent kept outside it, Nepali (BS) months. */
export const DEFAULT_SETTINGS: Settings = { budget: 8200, includeRent: false, monthMode: 'BS' };

const IDS = {
  budget: '#budget',
  includeRent: '#includeRent',
  monthMode: '#monthMode',
} as const satisfies Record<keyof Settings, string>;

export function settingsFrom(rows: readonly SettingRow[]): Settings {
  const get = (id: string) => rows.find((r) => r.id === id)?.value;
  const budget = get(IDS.budget);
  const includeRent = get(IDS.includeRent);
  const monthMode = get(IDS.monthMode);
  return {
    budget: typeof budget === 'number' && Number.isFinite(budget) && budget >= 0 ? budget : DEFAULT_SETTINGS.budget,
    includeRent: typeof includeRent === 'boolean' ? includeRent : DEFAULT_SETTINGS.includeRent,
    monthMode: monthMode === 'AD' || monthMode === 'BS' ? monthMode : DEFAULT_SETTINGS.monthMode,
  };
}

export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<string> {
  return db.settings.put({ id: IDS[key], value });
}
