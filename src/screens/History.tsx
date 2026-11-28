import { useCallback, useMemo, useState } from 'react';
import { EditSheet } from '../components/EditSheet';
import { EntryRow } from '../components/EntryRow';
import { formatBS, formatShort } from '../lib/dates';
import type { Entry } from '../lib/db';
import { groupByMonth, type MonthGroup } from '../lib/history';
import { useEntries, useSettings } from '../lib/hooks';
import { rs } from '../lib/money';

export function History() {
  const entries = useEntries();
  const settings = useSettings();
  const [editing, setEditing] = useState<Entry | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);
  const months = useMemo(
    () => (entries && settings ? groupByMonth(entries, settings) : null),
    [entries, settings],
  );

  return (
    <>
      <h1 className="font-display text-[2.75rem] leading-none">History</h1>
      {months?.length === 0 && (
        <p className="mt-6 text-muted-foreground">
          Nothing logged yet. What you add on Today shows up here, by month and day.
        </p>
      )}
      {settings &&
        months?.map((m) => <Month key={m.period.key} month={m} budget={settings.budget} onEdit={setEditing} />)}
      <EditSheet entry={editing} onClose={closeEditor} />
    </>
  );
}

function Month({ month, budget, onEdit }: { month: MonthGroup; budget: number; onEdit: (entry: Entry) => void }) {
  const id = `month-${month.period.key}`;
  const over = budget > 0 && month.counted > budget;
  return (
    <section aria-labelledby={id} className="cv-auto mt-10">
      <div className="flex items-end justify-between gap-4 border-b border-foreground pb-2">
        <h2 id={id} className="font-display text-[1.875rem] leading-none">
          {month.period.label}
        </h2>
        <p className="flex items-center gap-2 text-right">
          {over && <span className="pill-over">over</span>}
          <span>
            <span className="tnum font-semibold">{rs(month.counted)}</span>
            {budget > 0 && <span className="text-sm text-muted-foreground"> of {rs(budget)}</span>}
          </span>
        </p>
      </div>
      {month.outside > 0 && (
        <p className="mt-1.5 text-sm text-muted-foreground">
          Plus {rs(month.outside)} rent &amp; bills, kept outside the budget.
        </p>
      )}
      {month.days.map((day) => (
        <div key={day.date} className="mt-5">
          <h3 className="flex items-baseline justify-between text-sm">
            <span>
              <span className="font-semibold">{formatShort(day.date)}</span>
              <span className="text-muted-foreground"> · {formatBS(day.date, false)}</span>
            </span>
            <span className="tnum text-muted-foreground">{rs(day.total)}</span>
          </h3>
          <ul className="divide-y divide-border">
            {day.entries.map((e) => (
              <EntryRow key={e.id} entry={e} onEdit={onEdit} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
