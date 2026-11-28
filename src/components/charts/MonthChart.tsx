import { useState } from 'react';
import { addDays, formatShort } from '../../lib/dates';
import type { MonthStat } from '../../lib/insights';
import { rs } from '../../lib/money';

// Month-by-month spending: one series, so one colour and no legend box. The selected month
// is the emphasis (primary); the rest are context. A dashed line marks the budget (a
// threshold, not a grid). Hollow bars are months still running or logged on too few days,
// so a short bar is never mistaken for a cheap month.

const PLOT_HEIGHT = 160;

function niceScale(max: number): { top: number; step: number } {
  for (const step of [500, 1000, 2000, 2500, 5000, 10_000, 20_000, 25_000, 50_000, 100_000]) {
    const top = Math.ceil(max / step) * step;
    if (top / step <= 5) return { top, step };
  }
  const step = 10 ** Math.ceil(Math.log10(max / 5));
  return { top: Math.ceil(max / step) * step, step };
}

/** 950 → "950", 8,200 → "8.2K", 12,500 → "12.5K", 10,000 → "10K" */
export const compact = (n: number) => {
  const v = Math.round(n);
  if (v < 1000) return String(v);
  return `${Number((v / 1000).toFixed(1))}K`;
};

const shortLabel = (m: MonthStat) => m.period.label.split(' ')[0].slice(0, 3);
/** Still running, logging started part-way through, or too few days logged. */
const isHollow = (m: MonthStat) => !(m.complete && m.wellLogged);

function coverage(m: MonthStat): string {
  if (m.inProgress) return `Still running · logged ${m.daysLogged} of ${m.daysElapsed} days`;
  if (m.daysElapsed < m.daysInPeriod) return `Logging started ${formatShort(addDays(m.period.end, 1 - m.daysElapsed))}`;
  return `Logged on ${m.daysLogged} of ${m.daysElapsed} days`;
}

export function MonthChart({
  months,
  selected,
  budget,
  onSelect,
}: {
  months: MonthStat[];
  selected: number;
  budget: number;
  onSelect: (index: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const { top, step } = niceScale(Math.max(budget, 100, ...months.map((m) => m.counted)) * 1.08);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const y = (v: number) => (v / top) * 100;
  const share = (m: MonthStat) => (budget > 0 ? Math.round((m.counted / budget) * 100) : null);
  const describe = (m: MonthStat) =>
    [
      `${m.period.label}: ${rs(Math.round(m.counted))}`,
      share(m) !== null && `${share(m)}% of budget`,
      isHollow(m) && coverage(m).replace(/^./, (c) => c.toLowerCase()),
    ]
      .filter(Boolean)
      .join(', ');

  return (
    <figure className="mt-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        {budget > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-foreground" />
            Budget {rs(budget)}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-t-[2px] border-2 border-b-0 border-input" />
          Still running, or only partly logged
        </span>
      </div>

      <div className="mt-6 flex">
        <div className="relative w-9 shrink-0" style={{ height: PLOT_HEIGHT }} aria-hidden="true">
          {ticks.map((t) => (
            <span
              key={t}
              className="tnum absolute right-2 translate-y-1/2 text-[11px] leading-none text-muted-foreground"
              style={{ bottom: `${y(t)}%` }}
            >
              {compact(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1" style={{ height: PLOT_HEIGHT }}>
          {ticks.map((t) => (
            <span key={t} aria-hidden="true" className="absolute inset-x-0 border-t border-border" style={{ bottom: `${y(t)}%` }} />
          ))}
          {budget > 0 && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 border-t-2 border-dashed border-foreground"
              style={{ bottom: `${y(budget)}%` }}
            />
          )}
          <div className="absolute inset-0 flex items-end" role="group" aria-label="Spending by month. Choose a month to see it below.">
            {months.map((m, i) => {
              const chosen = i === selected;
              const fill = chosen ? 'bg-primary' : 'bg-input';
              const line = chosen ? 'border-primary' : 'border-input';
              return (
                <button
                  key={m.period.key}
                  type="button"
                  aria-pressed={chosen}
                  aria-label={describe(m)}
                  className="relative flex h-full flex-1 items-end justify-center"
                  onClick={() => onSelect(i)}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  <span
                    className={`block w-[min(24px,62%)] rounded-t-[4px] ${isHollow(m) ? `border-2 border-b-0 ${line}` : fill}`}
                    style={{ height: `${y(m.counted)}%`, minHeight: m.counted > 0 ? 3 : 0 }}
                  />
                  {chosen && (
                    <span
                      className="tnum pointer-events-none absolute bg-background px-0.5 text-[11px] font-semibold leading-none"
                      style={{ bottom: `calc(${y(m.counted)}% + 5px)` }}
                    >
                      {compact(m.counted)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {hover !== null && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-10 w-max max-w-[15rem] -translate-x-1/2 rounded-lg bg-foreground px-3 py-2 text-xs leading-snug text-background shadow-lg"
              style={{
                left: `clamp(5rem, ${((hover + 0.5) / months.length) * 100}%, calc(100% - 5rem))`,
                bottom: `calc(${y(months[hover].counted)}% + 22px)`,
              }}
            >
              <p className="text-sm font-semibold">{rs(Math.round(months[hover].counted))}</p>
              <p>
                {months[hover].period.label}
                {share(months[hover]) !== null && ` · ${share(months[hover])}% of budget`}
              </p>
              {isHollow(months[hover]) && <p>{coverage(months[hover])}</p>}
            </div>
          )}
        </div>
      </div>
      <div className="ml-9 mt-1.5 flex" aria-hidden="true">
        {months.map((m, i) => (
          <span
            key={m.period.key}
            className={`flex-1 text-center text-[11px] ${i === selected ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}
          >
            {shortLabel(m)}
          </span>
        ))}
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
              <th scope="col" className="py-1 font-semibold">Month</th>
              <th scope="col" className="py-1 text-right font-semibold">Spent</th>
              {budget > 0 && <th scope="col" className="py-1 text-right font-semibold">Of budget</th>}
              <th scope="col" className="py-1 text-right font-semibold">Days logged</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((m) => (
              <tr key={m.period.key} className="border-t border-border">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {m.period.label}
                </th>
                <td className="tnum py-1.5 text-right">{rs(Math.round(m.counted))}</td>
                {budget > 0 && <td className="tnum py-1.5 text-right">{share(m)}%</td>}
                <td className="tnum py-1.5 text-right">
                  {m.daysLogged} of {m.daysElapsed}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}
