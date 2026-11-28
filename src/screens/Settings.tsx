import { Download, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isDataPersistent } from '../lib/actions';
import { periodOf, type Period } from '../lib/budget';
import { categoryLabel } from '../lib/categories';
import { AD_MONTHS, formatDate, localISO, parseISO } from '../lib/dates';
import { FriendlyError } from '../lib/errors';
import { useEntries, useSettings, useToday } from '../lib/hooks';
import type { ImportPreview } from '../lib/importer';
import { isStandalone, useInstallPrompt } from '../lib/install';
import { num, rs, rsWhole } from '../lib/money';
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
            checked={settings.monthMode === 'AD'}
            onChange={() => void saveSetting('monthMode', 'AD')}
            title="English calendar month"
            hint={`This month: ${span(ad)}`}
          />
          <Choice
            name="month"
            checked={settings.monthMode === 'BS'}
            onChange={() => void saveSetting('monthMode', 'BS')}
            title="Nepali calendar month (BS)"
            hint={`${bs.label}: ${span(bs)}`}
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

type ImportState =
  | { step: 'idle' }
  | { step: 'reading' }
  | { step: 'preview'; preview: ImportPreview }
  | { step: 'saving'; preview: ImportPreview }
  | { step: 'error'; message: string };

function DataSection({ count, persistent }: { count: number; persistent: boolean | null }) {
  const [state, setState] = useState<ImportState>({ step: 'idle' });
  const fileInput = useRef<HTMLInputElement>(null);

  async function read(file: File) {
    setState({ step: 'reading' });
    try {
      const { previewFile } = await import('../lib/importer');
      setState({ step: 'preview', preview: await previewFile(file) });
    } catch (err) {
      setState({
        step: 'error',
        message: err instanceof FriendlyError ? err.message : 'That file could not be read. Is it an .xlsx workbook?',
      });
    }
  }

  async function commit(preview: ImportPreview) {
    setState({ step: 'saving', preview });
    try {
      const { commitImport } = await import('../lib/importer');
      const added = await commitImport(preview);
      setState({ step: 'idle' });
      showToast(added ? `Imported ${num(added)} ${added === 1 ? 'entry' : 'entries'}.` : 'Nothing new to import.');
    } catch {
      setState({ step: 'error', message: 'The import did not go through, and nothing was changed. Try again.' });
    }
  }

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
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void read(file);
          }}
        />
        {state.step !== 'preview' && state.step !== 'saving' && (
          <button
            type="button"
            className="btn-quiet mt-3"
            disabled={state.step === 'reading'}
            onClick={() => fileInput.current?.click()}
          >
            <Upload aria-hidden="true" className="h-4 w-4" />
            {state.step === 'reading' ? 'Reading…' : 'Choose a file'}
          </button>
        )}
        {state.step === 'error' && (
          <p role="alert" className="mt-3 text-[0.9375rem] font-semibold">
            {state.message}
          </p>
        )}
        {(state.step === 'preview' || state.step === 'saving') && (
          <ImportCard
            preview={state.preview}
            saving={state.step === 'saving'}
            onConfirm={() => void commit(state.preview)}
            onCancel={() => setState({ step: 'idle' })}
          />
        )}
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

function ImportCard({
  preview: p,
  saving,
  onConfirm,
  onCancel,
}: {
  preview: ImportPreview;
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const existing = p.entries.length - p.fresh.length;
  const top = p.byCategory.slice(0, 5);
  const rest = p.byCategory.length - top.length;
  return (
    <div role="region" aria-label="Import preview" className="mt-4 rounded-xl border border-input bg-card p-4">
      <p className="font-semibold">
        {p.fileName}
        {p.sheetName && <span className="font-normal text-muted-foreground"> · {p.sheetName}</span>}
      </p>
      <p className="mt-1">
        {num(p.entries.length)} entries, {formatDate(p.first)} to {formatDate(p.last)}, {rs(p.total)} in all.
      </p>
      <ul className="mt-3 space-y-1 text-[0.9375rem]">
        {top.map((c) => (
          <li key={c.category} className="flex justify-between gap-4">
            <span>{categoryLabel(c.category)}</span>
            <span className="tnum">{rs(c.amount)}</span>
          </li>
        ))}
        {rest > 0 && (
          <li className="text-muted-foreground">
            and {rest} more {rest === 1 ? 'category' : 'categories'}
          </li>
        )}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        {p.fresh.length === 0
          ? 'Everything in this file is already in Kharcha.'
          : `${num(p.fresh.length)} new${existing ? `, ${num(existing)} already here` : ''}.`}
        {p.skipped > 0 && ` ${num(p.skipped)} ${p.skipped === 1 ? 'row has' : 'rows have'} no readable date, item or amount and will be left out.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {p.fresh.length > 0 ? (
          <>
            <button type="button" className="btn-primary" disabled={saving} onClick={onConfirm}>
              {saving ? 'Importing…' : `Import ${num(p.fresh.length)} ${p.fresh.length === 1 ? 'entry' : 'entries'}`}
            </button>
            <button type="button" className="btn-quiet" disabled={saving} onClick={onCancel}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn-quiet" onClick={onCancel}>
            Done
          </button>
        )}
      </div>
    </div>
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
