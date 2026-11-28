import { useMemo, useState } from 'react';
import type { BudgetSettings } from '../../lib/budget';
import { addDays, formatBS, formatLong, formatShort, parseISO, toBS, type ISODate } from '../../lib/dates';
import { dayStats, type MonthStat } from '../../lib/insights';
import { rs } from '../../lib/money';

// Day by day: a month calendar with one dot per day, its area in proportion to what was spent
// (size, not shade, carries the amount, so the palette needs no extra tints). Rent-only days
// get a ring. Tapping a day lists what was bought.

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MAX_DOT = 28;
const MIN_DOT = 6;

export function MonthCalendar({
  month,
  settings,
  today,
}: {
  month: MonthStat;
  settings: BudgetSettings;
  today: ISODate;
}) {
  const [selected, setSelected] = useState<ISODate | null>(null);
  const [showTable, setShowTable] = useState(false);
  const days = useMemo(() => dayStats(month, settings), [month, settings]);

  const dates: ISODate[] = [];
  for (let d = month.period.start; d <= month.period.end; d = addDays(d, 1)) dates.push(d);
  const { y, m, d } = parseISO(month.period.start);
  const lead = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const stats = [...days.values()];
  const max = Math.max(1, ...stats.map((s) => s.counted));
  const busiest = stats.filter((s) => s.counted > 0).sort((a, b) => b.counted - a.counted)[0];
  const dayNumber = (iso: ISODate) => (settings.monthMode === 'BS' ? (toBS(iso)?.day ?? parseISO(iso).d) : parseISO(iso).d);
  const dot = (v: number) => MIN_DOT + Math.sqrt(v / max) * (MAX_DOT - MIN_DOT);
  const chosen = selected ? days.get(selected) : undefined;

  return (
    <figure className="mt-4">
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted-foreground" aria-hidden="true">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="pb-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={`Spending by day in ${month.period.label}`}>
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden="true" />
        ))}
        {dates.map((iso) => {
          const s = days.get(iso);
          const isChosen = iso === selected;
          const spent = s ? s.counted + s.outside : 0;
          return (
            <button
              key={iso}
              type="button"
              disabled={iso > today}
              aria-pressed={isChosen}
              aria-label={`${formatLong(iso)}: ${s ? `${rs(Math.round(spent))}, ${s.entries.length} ${s.entries.length === 1 ? 'item' : 'items'}` : 'nothing logged'}`}
              onClick={() => setSelected(isChosen ? null : iso)}
              className={`relative grid aspect-square place-items-center rounded-lg ${isChosen ? 'bg-card ring-2 ring-primary' : 'hover:bg-card'} disabled:cursor-default disabled:hover:bg-transparent`}
            >
              <span
                aria-hidden="true"
                className={`absolute left-1 top-0.5 text-[10px] leading-none ${iso === today ? 'font-semibold text-foreground underline underline-offset-2' : 'text-muted-foreground'}`}
              >
                {dayNumber(iso)}
              </span>
              {s && s.counted > 0 && (
                <span aria-hidden="true" className="rounded-full bg-primary" style={{ width: dot(s.counted), height: dot(s.counted) }} />
              )}
              {s && s.counted === 0 && s.outside > 0 && (
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-primary" />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4" aria-live="polite">
        {selected ? (
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{formatLong(selected)}</span>
              <span className="tnum font-semibold">{rs(Math.round(chosen ? chosen.counted + chosen.outside : 0))}</span>
            </p>
            <p className="text-sm text-muted-foreground">{formatBS(selected)}</p>
            {chosen ? (
              <ul className="mt-2 space-y-1 text-[0.9375rem]">
                {chosen.entries.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{e.item}</span>
                    <span className="tnum">{rs(e.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted-foreground">Nothing logged this day.</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Bigger dots mean more spent{stats.some((s) => s.counted === 0 && s.outside > 0) ? '; a ring is rent or bills only' : ''}. Tap a
            day to see what you bought.
            {busiest && ` Busiest day: ${formatShort(busiest.date)}, ${rs(Math.round(busiest.counted))}.`}
          </p>
        )}
      </div>

      <button
        type="button"
        className="mt-3 text-sm font-semibold underline underline-offset-4"
        aria-expanded={showTable}
        onClick={() => setShowTable((v) => !v)}
      >
        {showTable ? 'Hide the table' : 'Show as a table'}
      </button>
      {showTable && (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="py-1 font-semibold">Day</th>
              <th scope="col" className="py-1 text-right font-semibold">Spent</th>
              <th scope="col" className="py-1 text-right font-semibold">Items</th>
            </tr>
          </thead>
          <tbody>
            {stats
              .sort((a, b) => (a.date < b.date ? -1 : 1))
              .map((s) => (
                <tr key={s.date} className="border-t border-border">
                  <th scope="row" className="py-1.5 text-left font-normal">
                    {formatShort(s.date)}
                  </th>
                  <td className="tnum py-1.5 text-right">{rs(Math.round(s.counted + s.outside))}</td>
                  <td className="tnum py-1.5 text-right">{s.entries.length}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}
