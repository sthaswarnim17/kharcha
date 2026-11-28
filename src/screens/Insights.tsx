import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryBars, type CategoryRow } from '../components/charts/CategoryBars';
import { MonthCalendar } from '../components/charts/MonthCalendar';
import { MonthChart } from '../components/charts/MonthChart';
import { ImportPanel } from '../components/ImportPanel';
import { countsTowardBudget } from '../lib/budget';
import { categoryLabel } from '../lib/categories';
import { formatDate, formatShort } from '../lib/dates';
import { useEntries, useSettings, useToday } from '../lib/hooks';
import {
  extras, monthStats, overall, projectedTotal, topItems, usualFor,
  type MonthStat, type Overall, type Usual,
} from '../lib/insights';
import { num, rs, rsWhole } from '../lib/money';
import type { Settings } from '../lib/settings';

const CHART_MONTHS = 12;

function Title() {
  return <h1 className="font-display text-[2.75rem] leading-none">Insights</h1>;
}

export default function Insights() {
  const today = useToday();
  const settings = useSettings();
  const entries = useEntries();
  const months = useMemo(
    () => (entries && settings ? monthStats(entries, settings, today) : null),
    [entries, settings, today],
  );
  const [chosenKey, setChosenKey] = useState<string | null>(null);

  if (!months || !settings || !entries) return <Title />;
  if (months.length === 0) return <Empty />;

  const found = chosenKey ? months.findIndex((m) => m.period.key === chosenKey) : -1;
  const index = found === -1 ? months.length - 1 : found;
  const m = months[index];
  const choose = (i: number) => setChosenKey(months[i].period.key);

  // The chart shows up to a year, ending at the latest month, and always includes the chosen one.
  const start = Math.min(index, Math.max(0, months.length - CHART_MONTHS));
  const visible = months.slice(start, start + CHART_MONTHS);

  // A gap in logging looks like saving, so a month logged on too few days is never compared.
  const usual = m.wellLogged ? usualFor(months, index) : null;
  const all = overall(entries, months, settings.budget);

  return (
    <>
      <Title />
      <Summary
        m={m}
        usual={usual}
        settings={settings}
        onPrev={index > 0 ? () => choose(index - 1) : undefined}
        onNext={index < months.length - 1 ? () => choose(index + 1) : undefined}
      />

      <section aria-labelledby="by-month" className="mt-12">
        <h2 id="by-month" className="label">
          Month by month
        </h2>
        <MonthChart months={visible} selected={index - start} budget={settings.budget} onSelect={(i) => choose(start + i)} />
        {all && all.fullMonths > 0 && settings.budget > 0 && (
          <p className="mt-3 text-[0.9375rem]">
            Under budget in {all.underBudget} of the {all.fullMonths} {all.fullMonths === 1 ? 'month' : 'months'} you logged
            steadily{all.perDay !== null && `, about ${rsWhole(all.perDay)} a day`}.
          </p>
        )}
      </section>

      {m.entries.length > 0 && <WhereItWent m={m} usual={usual} settings={settings} />}
      <SmallThings m={m} />

      <section aria-labelledby="by-day" className="mt-12">
        <h2 id="by-day" className="label">
          Day by day
        </h2>
        <MonthCalendar key={m.period.key} month={m} settings={settings} today={today} />
      </section>

      <MostBought m={m} />
      {all && <AllTime all={all} />}
    </>
  );
}

function Summary({
  m,
  usual,
  settings,
  onPrev,
  onNext,
}: {
  m: MonthStat;
  usual: Usual | null;
  settings: Settings;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const { budget } = settings;
  const left = budget - m.counted;
  const projected = projectedTotal(m);

  let comparison = '';
  if (usual && m.entries.length > 0) {
    const diff = m.counted - usual.total;
    const way = diff > 0 ? 'more' : 'less';
    if (Math.abs(diff) < usual.total * 0.03) {
      comparison = `About the same as your usual ${m.inProgress ? 'by this point in the month' : 'month'} (${rsWhole(usual.total)}).`;
    } else if (m.inProgress) {
      comparison = `${rsWhole(Math.abs(diff))} ${way} than you usually spend by this point (${rsWhole(usual.total)}).`;
    } else {
      const pct = usual.total > 0 ? ` (${Math.round((Math.abs(diff) / usual.total) * 100)}%)` : '';
      comparison = `${rsWhole(Math.abs(diff))}${pct} ${way} than your usual month of ${rsWhole(usual.total)}.`;
    }
  }

  return (
    <section aria-labelledby="month-summary" className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 id="month-summary" className="label">
          {m.period.label}
          {m.inProgress ? ' · so far' : ''}
        </h2>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Previous month"
            disabled={!onPrev}
            onClick={onPrev}
            className="grid h-11 w-11 place-items-center rounded-full border border-input hover:border-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            disabled={!onNext}
            onClick={onNext}
            className="grid h-11 w-11 place-items-center rounded-full border border-input hover:border-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <p className="mt-3 font-display text-[3.75rem] leading-none tracking-tight">
        <span className="mr-1.5 text-[0.4em] tracking-normal">Rs</span>
        {num(Math.round(m.counted))}
      </p>
      {budget > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-lg">
          {left <= -0.5 ? (
            <>
              <span className="pill-over">over</span>
              budget by {rsWhole(-left)}
            </>
          ) : m.inProgress ? (
            `${rsWhole(left)} of your ${rsWhole(budget)} budget left`
          ) : (
            `${rsWhole(left)} under your ${rsWhole(budget)} budget`
          )}
        </p>
      )}
      <ul className="mt-3 space-y-1.5 text-[0.9375rem]">
        {comparison && <li>{comparison}</li>}
        {projected !== null && (
          <li>
            At this pace, about {rsWhole(projected)} by {formatShort(m.period.end)}
            {budget > 0 && projected > budget ? ', which is over budget' : ''}.
          </li>
        )}
        {m.outside > 0 && <li className="text-muted-foreground">Plus {rs(m.outside)} rent &amp; bills, kept outside the budget.</li>}
        {m.entries.length === 0 ? (
          <li className="text-muted-foreground">Nothing logged in {m.period.label}.</li>
        ) : (
          !m.wellLogged && (
            <li className="text-muted-foreground">
              Logged on {m.daysLogged} of {m.daysElapsed} days{m.inProgress ? ' so far' : ''}, so some spending may be missing.
            </li>
          )
        )}
      </ul>
    </section>
  );
}

function WhereItWent({ m, usual, settings }: { m: MonthStat; usual: Usual | null; settings: Settings }) {
  const rows: CategoryRow[] = [...m.byCategory]
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({
      category,
      amount,
      usual: usual ? (usual.byCategory.get(category) ?? 0) : null,
      outside: !countsTowardBudget({ category }, settings),
    }))
    .sort((a, b) => Number(a.outside) - Number(b.outside) || b.amount - a.amount);

  const changes = rows
    .filter((r) => !r.outside && r.usual !== null)
    .map((r) => ({ r, diff: r.amount - (r.usual ?? 0) }))
    .filter(({ r, diff }) => Math.abs(diff) >= 200 && (r.usual === 0 || Math.abs(diff) / (r.usual ?? 1) >= 0.25));
  const rise = [...changes].sort((a, b) => b.diff - a.diff)[0];
  const drop = [...changes].sort((a, b) => a.diff - b.diff)[0];

  return (
    <section aria-labelledby="where" className="mt-12">
      <h2 id="where" className="label">
        Where it went
      </h2>
      {rise && rise.diff > 0 ? (
        <p className="mt-3 text-[0.9375rem]">
          Biggest rise: {categoryLabel(rise.r.category)}, {rsWhole(rise.diff)} above usual.
        </p>
      ) : (
        drop &&
        drop.diff < 0 && (
          <p className="mt-3 text-[0.9375rem]">
            Biggest drop: {categoryLabel(drop.r.category)}, {rsWhole(-drop.diff)} below usual.
          </p>
        )
      )}
      <CategoryBars rows={rows} />
    </section>
  );
}

function SmallThings({ m }: { m: MonthStat }) {
  const x = extras(m);
  if (!x) return null;
  return (
    <section aria-labelledby="small-things" className="mt-12">
      <h2 id="small-things" className="label">
        Small things add up
      </h2>
      <p className="mt-3">
        Snacks, eating out and events: {x.count} {x.count === 1 ? 'buy' : 'buys'}, {rs(Math.round(x.total))}
        {m.counted > 0 ? ` (${Math.round(x.share * 100)}% of the month)` : ''}.
      </p>
      {x.perYear !== null && (
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">At this pace that is about {rsWhole(x.perYear)} a year.</p>
      )}
      <ul className="mt-3 flex flex-wrap gap-2">
        {x.top.map((t) => (
          <li key={t.key} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input px-3 text-[0.9375rem]">
            {t.name}
            <span className="tnum text-muted-foreground">× {t.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MostBought({ m }: { m: MonthStat }) {
  const top = topItems(
    m.entries.filter((e) => e.category !== 'rent'),
    5,
  );
  if (top.length === 0) return null;
  return (
    <section aria-labelledby="most-bought" className="mt-12">
      <h2 id="most-bought" className="label">
        Most bought in {m.period.label.split(' ')[0]}
      </h2>
      <ol className="mt-2 divide-y divide-border">
        {top.map((t) => (
          <li key={t.key} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate">{t.name}</span>
              <span className="block text-sm text-muted-foreground">
                {t.count === 1 ? `Once, ${rs(t.typical)}` : `${t.count} times, usually ${rs(Math.round(t.typical))}`}
              </span>
            </span>
            <span className="tnum font-semibold">{rs(Math.round(t.total))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function AllTime({ all }: { all: Overall }) {
  return (
    <section aria-labelledby="all-time" className="mt-12 border-t border-border pt-6">
      <h2 id="all-time" className="label">
        All time
      </h2>
      <p className="mt-3 text-[0.9375rem]">
        Since {formatDate(all.first)}: {num(all.count)} {all.count === 1 ? 'entry' : 'entries'}, {rs(Math.round(all.total))} in all.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        “Usual” is the middle value of your last six steadily logged months, the ones where no more than a week went
        unlogged. Months still running are compared with what you usually spend by the same day.
      </p>
    </section>
  );
}

function Empty() {
  return (
    <>
      <Title />
      <p className="mt-6">Charts of where your money goes appear here once something is logged.</p>
      <section aria-labelledby="bring-history" className="mt-6 rounded-xl border border-border bg-card p-5">
        <h2 id="bring-history" className="font-semibold">
          Start with your Excel history
        </h2>
        <p className="mt-1 text-muted-foreground">
          Import FINANCE.xlsx and every month you have tracked shows up here at once. It stays on this device.
        </p>
        <ImportPanel buttonLabel="Choose FINANCE.xlsx" primary />
      </section>
    </>
  );
}
