import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ImportPanel } from '../components/ImportPanel';
import { isDataPersistent } from '../lib/actions';
import { periodOf, type Period } from '../lib/budget';
import { AD_MONTHS, localISO, parseISO } from '../lib/dates';
import { useEntries, useSettings, useToday } from '../lib/hooks';
import { isStandalone, useInstallPrompt } from '../lib/install';
import { num, rs, rsWhole } from '../lib/money';
import { openInsights } from '../lib/route';
import { saveSetting, type Settings as SettingsValues } from '../lib/settings';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '../lib/theme';
import { showToast } from '../lib/toast';

export function Settings() {
  const settings = useSettings();
  const entries = useEntries();
  const count = entries?.length;
  const [persistent, setPersistent] = useState<boolean | null | undefined>(undefined);

  useEffect(() => {
    void isDataPersistent().then(setPersistent);
  }, [count]);

  // Everything below the heading appears in one go once it has loaded (a few milliseconds),
  // so nothing already on screen gets pushed down.
  const ready = settings !== undefined && count !== undefined && persistent !== undefined;

  useEffect(() => {
    if (ready && window.location.hash.includes('import')) document.getElementById('data')?.scrollIntoView();
  }, [ready]);

  return (
    <>
      <h1 className="font-display text-[2.75rem] leading-none">Settings</h1>
      {ready && (
        <>
          <BudgetSection settings={settings} />
          <DataSection count={count} persistent={persistent} />
          <AppSection />
        </>
      )}
    </>
  );
}

// ---- Budget --------------------------------------------------------------------------------

const shortMonth = (iso: string) => AD_MONTHS[parseISO(iso).m - 1].slice(0, 3);
const span = (p: Period) => `${parseISO(p.start).d} ${shortMonth(p.start)} – ${parseISO(p.end).d} ${shortMonth(p.end)}`;

function BudgetSection({ settings }: { settings: SettingsValues }) {
  const today = useToday();
  const [draft, setDraft] = useState(String(settings.budget));
  const [error, setError] = useState('');

  useEffect(() => setDraft(String(settings.budget)), [settings.budget]);

  function commit() {
    const value = Math.round(Number(draft.replace(/[,\s]/g, '')));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter the monthly budget in rupees, like 8200.');
      return;
    }
    setError('');
    if (value === settings.budget) return;
    void saveSetting('budget', value);
    showToast(`Budget set to ${rs(value)} a month.`);
  }

  const ad = periodOf(today, 'AD');
  const bs = periodOf(today, 'BS');

  return (
    <section aria-labelledby="budget-heading" className="mt-10">
      <h2 id="budget-heading" className="label">
        Budget
      </h2>

      <form
        className="mt-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        <label htmlFor="budget" className="block font-semibold">
          Monthly budget
        </label>
        <div className="mt-2 flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
              Rs
            </span>
            <input
              id="budget"
              className="field tnum pl-11"
              inputMode="numeric"
              autoComplete="off"
              value={draft}
              aria-invalid={error ? true : undefined}
              aria-describedby="budget-hint"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
            />
          </div>
          <button type="submit" className="btn-quiet h-12">
            Save
          </button>
        </div>
        <p id="budget-hint" className={`mt-2 text-sm ${error ? 'font-semibold' : 'text-muted-foreground'}`}>
          {error || `About ${rsWhole(settings.budget / 30)} a day.`}
        </p>
      </form>

      <label className="mt-6 flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
          checked={settings.includeRent}
          onChange={(e) => void saveSetting('includeRent', e.target.checked)}
        />
        <span>
          <span className="block font-semibold">Count rent &amp; bills in the budget</span>
          <span className="block text-sm text-muted-foreground">
            When off, rent and bills are still logged, but “left for today” covers day-to-day spending only.
          </span>
        </span>
      </label>

      <fieldset className="mt-6">
        <legend className="font-semibold">Budget month</legend>
        <div className="mt-3 space-y-3">
          <Choice
            name="month"
            checked={settings.monthMode === 'BS'}
            onChange={() => void saveSetting('monthMode', 'BS')}
            title="Nepali calendar month (BS)"
            hint={`${bs.label}: ${span(bs)}. Dates are picked on a Nepali calendar.`}
          />
          <Choice
            name="month"
            checked={settings.monthMode === 'AD'}
            onChange={() => void saveSetting('monthMode', 'AD')}
            title="English calendar month"
            hint={`This month: ${span(ad)}. Dates use your phone's own calendar.`}
          />
        </div>
      </fieldset>
    </section>
  );
}

function Choice({
  name,
  checked,
  onChange,
  title,
  hint,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  hint?: string;
}) {
  return (
    <label className="flex items-start gap-3">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
      <span>
        <span className="block">{title}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

// ---- Data ----------------------------------------------------------------------------------

function DataSection({ count, persistent }: { count: number; persistent: boolean | null }) {
  async function downloadBackup() {
    const { backupJSON } = await import('../lib/importer');
    const url = URL.createObjectURL(new Blob([await backupJSON()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `kharcha-backup-${localISO()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <section id="data" aria-labelledby="data-heading" className="mt-12 scroll-mt-6">
      <h2 id="data-heading" className="label">
        Your data
      </h2>

      <div className="mt-4">
        <p className="font-semibold">Import</p>
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          FINANCE.xlsx, any sheet with Date, Item and Amount columns, or a Kharcha backup. Entries already here are
          skipped, so importing the same file twice is safe.
        </p>
        <ImportPanel afterImport={openInsights} />
      </div>

      <div className="mt-8">
        <p className="font-semibold">Backup</p>
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          {`${num(count)} ${count === 1 ? 'entry is' : 'entries are'} saved on this device only. `}
          {persistent === true && 'The browser will not clear them on its own. '}
          {persistent === false && 'The browser may clear them if the device runs low on space; installing the app protects them. '}
          Keep a copy now and then.
        </p>
        <button type="button" className="btn-quiet mt-3" onClick={() => void downloadBackup()} disabled={!count}>
          <Download aria-hidden="true" className="h-4 w-4" />
          Download a backup
        </button>
      </div>
    </section>
  );
}

// ---- App -----------------------------------------------------------------------------------

function AppSection() {
  const install = useInstallPrompt();
  const [theme, setTheme] = useState<ThemeChoice>(getThemeChoice);
  const choose = (choice: ThemeChoice) => {
    setTheme(choice);
    setThemeChoice(choice);
  };

  return (
    <section aria-labelledby="app-heading" className="mt-12">
      <h2 id="app-heading" className="label">
        App
      </h2>

      <div className="mt-4">
        <p className="font-semibold">Install</p>
        {isStandalone() ? (
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">Installed. Kharcha opens like an app and works offline.</p>
        ) : install ? (
          <>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
              Put Kharcha on this device so it opens like an app and works offline.
            </p>
            <button type="button" className="btn-primary mt-3" onClick={() => void install()}>
              Install Kharcha
            </button>
          </>
        ) : (
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">
            iPhone: Safari → Share → Add to Home Screen. Android: Chrome menu → Install app. Laptop: the install icon in
            Chrome or Edge’s address bar.
          </p>
        )}
      </div>

      <fieldset className="mt-6">
        <legend className="font-semibold">Theme</legend>
        <div className="mt-3 space-y-3">
          <Choice name="theme" checked={theme === 'system'} onChange={() => choose('system')} title="Match this device" />
          <Choice name="theme" checked={theme === 'light'} onChange={() => choose('light')} title="Light" />
          <Choice name="theme" checked={theme === 'dark'} onChange={() => choose('dark')} title="Dark" />
        </div>
      </fieldset>

      <p className="mt-10 text-sm text-muted-foreground">
        Kharcha {__APP_VERSION__}. Your entries stay on this device; nothing is sent anywhere.
      </p>
    </section>
  );
}
