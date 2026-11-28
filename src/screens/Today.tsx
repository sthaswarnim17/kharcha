import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import { DayPicker } from '../components/DayPicker';
import { EditSheet } from '../components/EditSheet';
import { EntryRow } from '../components/EntryRow';
import { ImportPanel } from '../components/ImportPanel';
import { addEntries, removeEntries } from '../lib/actions';
import { todayStatus, type MonthMode, type TodayStatus } from '../lib/budget';
import { dayLabel, formatBS, formatLong, type ISODate } from '../lib/dates';
import type { Entry } from '../lib/db';
import { byNewest, useEntries, useSettings, useToday } from '../lib/hooks';
import { monthStats, type MonthStat } from '../lib/insights';
import { itemStats, quickPicks, suggestions, type ItemStat } from '../lib/items';
import { num, rs, rsWhole } from '../lib/money';
import { completeFragment, currentFragment, parseQuickAdd, type ParsedItem } from '../lib/parse';
import { openInsights } from '../lib/route';
import { DEFAULT_SETTINGS } from '../lib/settings';
import { showToast } from '../lib/toast';

export function Today() {
  const today = useToday();
  const settings = useSettings();
  const entries = useEntries();
  const [picked, setPicked] = useState<ISODate | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);
  const date = picked && picked !== today ? picked : today;

  const stats = useMemo(() => itemStats(entries ?? [], today), [entries, today]);
  const status = useMemo(
    () => (entries && settings ? todayStatus(entries, today, settings) : null),
    [entries, settings, today],
  );
  // A week or more with nothing logged this month (after logging before it) makes what is
  // left look bigger than it is, so the hero says so.
  const patchy = useMemo(() => {
    if (!entries || !settings) return undefined;
    const current = monthStats(entries, settings, today).find((m) => m.inProgress);
    return current && current.longestGap > 7 ? current : undefined;
  }, [entries, settings, today]);

  return (
    <>
      <h1 className="sr-only">Today</h1>
      <p className="text-[0.9375rem] text-muted-foreground">
        {formatLong(today)} · {formatBS(today)}
      </p>

      {status ? <Hero s={status} patchy={patchy} /> : <div className="h-[13rem]" aria-hidden="true" />}

      <QuickAdd
        stats={stats}
        date={date}
        today={today}
        mode={settings?.monthMode ?? DEFAULT_SETTINGS.monthMode}
        onPickDate={(d) => setPicked(d === today ? null : d)}
      />

      {entries?.length === 0 && <FirstRun />}

      {entries && <DayList entries={entries} date={date} today={today} onEdit={setEditing} />}

      <EditSheet entry={editing} onClose={closeEditor} />
    </>
  );
}

function Hero({ s, patchy }: { s: TodayStatus; patchy?: MonthStat }) {
  const month = s.period.label.split(' ')[0];
  if (s.budget <= 0) {
    return (
      <section aria-label="Budget" className="mt-6">
        <p className="font-display text-[3rem] leading-none">No budget yet</p>
        <a href="#/settings" className="btn-quiet mt-4">
          Set a monthly budget
        </a>
      </section>
    );
  }

  const spent = s.spentOtherDays + s.spentToday;
  const overMonth = s.leftInPeriod <= -0.5;
  const overToday = !overMonth && s.leftToday <= -0.5;
  const big = overMonth ? -s.leftInPeriod : overToday ? -s.leftToday : Math.max(0, s.leftToday);
  const perDayAfterToday = s.daysLeft > 1 ? s.leftInPeriod / (s.daysLeft - 1) : 0;
  const fill = Math.min(100, (spent / s.budget) * 100);

  return (
    <section aria-label="Budget" className="mt-6">
      <p className="font-display text-[4.75rem] leading-none tracking-tight">
        <span className="mr-1.5 text-[0.4em] tracking-normal">Rs</span>
        {num(Math.round(big))}
      </p>
      <p className="mt-3 flex items-center gap-2 text-lg">
        {overMonth || overToday ? (
          <>
            <span className="pill-over">over</span>
            {overMonth ? `the ${month} budget` : 'today’s share'}
          </>
        ) : (
          'left for today'
        )}
      </p>
      {!overMonth && s.spentToday > 0 && (
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          {overToday && s.daysLeft > 1
            ? `From tomorrow, ${rsWhole(perDayAfterToday)} a day keeps you on budget.`
            : `Today’s share is ${rsWhole(s.share)}; you’ve spent ${rsWhole(s.spentToday)}.`}
        </p>
      )}

      <div className="mt-6">
        <div className="h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${fill}%` }} />
        </div>
        <p className="mt-2 text-[0.9375rem]">
          {overMonth
            ? `Spent ${rsWhole(spent)} of ${rsWhole(s.budget)} in ${month}.`
            : `${rsWhole(s.leftInPeriod)} left in ${month} · ${s.daysLeft === 1 ? 'last day' : `${s.daysLeft} days to go`}`}
        </p>
        {s.outside > 0 && (
          <p className="mt-0.5 text-sm text-muted-foreground">
            Rent &amp; bills {rs(s.outside)} this month, kept outside the budget.
          </p>
        )}
        {patchy && (
          <p className="mt-0.5 text-sm text-muted-foreground">
            Only {patchy.daysLogged} {patchy.daysLogged === 1 ? 'day' : 'days'} of {month} {patchy.daysLogged === 1 ? 'is' : 'are'}{' '}
            logged, so what is left may look bigger than it really is.
          </p>
        )}
      </div>
    </section>
  );
}

function QuickAdd({
  stats,
  date,
  today,
  mode,
  onPickDate,
}: {
  stats: Map<string, ItemStat>;
  date: ISODate;
  today: ISODate;
  mode: MonthMode;
  onPickDate: (date: ISODate) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const fragment = currentFragment(text);
  const typed = fragment.text !== '' && !fragment.hasAmount ? suggestions(stats, fragment.text) : [];
  const picks = useMemo(() => quickPicks(stats), [stats]);

  async function add(items: ParsedItem[]) {
    const added = await addEntries(items, date);
    const total = added.reduce((sum, e) => sum + e.amount, 0);
    const what = added.length === 1 ? added[0].item : `${added.length} items`;
    const where = date === today ? '' : ` to ${dayLabel(date, today)}`;
    showToast(`Added ${what} · ${rs(total)}${where}`, {
      label: 'Undo',
      run: () => void removeEntries(added.map((e) => e.id)),
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const result = parseQuickAdd(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setBusy(true);
    try {
      await add(result.items);
      setText('');
      setError('');
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  function fill(s: ItemStat) {
    setText(completeFragment(text, fragment.start, `${s.name} ${s.lastAmount}`));
    setError('');
    // Focus now, before the tapped suggestion disappears; the caret lands after the new text.
    input.current?.focus();
  }

  return (
    <section aria-label="Add spending" className="mt-9">
      <form onSubmit={submit} noValidate>
        <label htmlFor="quick-add" className="sr-only">
          What did you spend on? For example: eggs 170, jar 60
        </label>
        <div className="flex gap-2">
          <input
            ref={input}
            id="quick-add"
            className="field flex-1"
            value={text}
            placeholder="e.g. eggs 170, jar 60"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            aria-invalid={error ? true : undefined}
            aria-describedby="quick-add-error"
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
          />
          <button type="submit" className="btn-primary h-12 px-6" disabled={busy}>
            Add
          </button>
        </div>
        <p id="quick-add-error" role="alert" className="mt-2 text-sm font-semibold empty:mt-0">
          {error}
        </p>
      </form>

      <div className="mt-3">
        <DayPicker date={date} today={today} mode={mode} onChange={onPickDate} />
      </div>

      {typed.length > 0 ? (
        <ItemButtons title="Suggestions" items={typed} onPick={fill} />
      ) : (
        text.trim() === '' &&
        picks.length > 0 && (
          <ItemButtons title="Tap to add" items={picks} onPick={(s) => void add([{ item: s.name, amount: s.lastAmount }])} />
        )
      )}
    </section>
  );
}

function ItemButtons({ title, items, onPick }: { title: string; items: ItemStat[]; onPick: (s: ItemStat) => void }) {
  return (
    <div className="mt-6">
      <h2 className="label">{title}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((s) => (
          <li key={s.key}>
            <button type="button" className="chip" onClick={() => onPick(s)}>
              <span>{s.name}</span>
              <span className="tnum text-muted-foreground">{num(s.lastAmount)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DayList({
  entries,
  date,
  today,
  onEdit,
}: {
  entries: Entry[];
  date: ISODate;
  today: ISODate;
  onEdit: (entry: Entry) => void;
}) {
  const list = useMemo(() => entries.filter((e) => e.date === date).sort(byNewest), [entries, date]);
  const total = list.reduce((sum, e) => sum + e.amount, 0);
  return (
    <section aria-labelledby="day-heading" className="mt-10">
      <div className="flex items-baseline justify-between border-b border-border pb-2">
        <h2 id="day-heading" className="label">
          {date === today ? 'Today' : dayLabel(date, today)}
        </h2>
        <span className="tnum text-sm font-semibold">{rs(total)}</span>
      </div>
      {list.length === 0 ? (
        <p className="py-4 text-muted-foreground">Nothing logged {date === today ? 'today' : 'for this day'} yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.map((e) => (
            <EntryRow key={e.id} entry={e} onEdit={onEdit} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FirstRun() {
  return (
    <section aria-labelledby="first-run" className="mt-8 rounded-xl border border-border bg-card p-5">
      <h2 id="first-run" className="font-semibold">
        Bring in your Excel history
      </h2>
      <p className="mt-1 text-muted-foreground">
        Import FINANCE.xlsx and your past months come along, sorted into categories and charted in Insights. It stays on
        this device.
      </p>
      <ImportPanel buttonLabel="Choose FINANCE.xlsx" afterImport={openInsights} />
    </section>
  );
}
