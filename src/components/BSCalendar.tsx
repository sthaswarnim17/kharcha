import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AD_MONTHS, BS_MONTHS, addDays, bsMonthRange, daysBetween, formatBS, formatLong, parseISO, toBS, type ISODate,
} from '../lib/dates';

// A Nepali (Bikram Sambat) month calendar in a bottom sheet. Big numbers are BS days; the small
// number under each is the AD date, so either calendar can be read at a glance.

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const shortAD = (iso: ISODate) => {
  const { d, m } = parseISO(iso);
  return `${d} ${AD_MONTHS[m - 1].slice(0, 3)}`;
};

export function BSCalendarSheet({
  open,
  value,
  today,
  max,
  onPick,
  onClose,
}: {
  open: boolean;
  value: ISODate;
  today: ISODate;
  /** Days after this cannot be picked. */
  max?: ISODate;
  onPick: (date: ISODate) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label="Pick a date"
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      {open && <Month value={value} today={today} max={max} onPick={onPick} close={() => ref.current?.close()} />}
    </dialog>
  );
}

function Month({
  value,
  today,
  max,
  onPick,
  close,
}: {
  value: ISODate;
  today: ISODate;
  max?: ISODate;
  onPick: (date: ISODate) => void;
  close: () => void;
}) {
  const start = toBS(value) ?? toBS(today)!;
  const [view, setView] = useState({ year: start.year, month: start.month });
  const shift = (delta: number) =>
    setView((v) => {
      let month = v.month + delta;
      let year = v.year;
      if (month < 1) [month, year] = [12, year - 1];
      if (month > 12) [month, year] = [1, year + 1];
      return { year, month };
    });

  const range = bsMonthRange(view.year, view.month);
  if (!range) return null;
  const prev = view.month === 1 ? bsMonthRange(view.year - 1, 12) : bsMonthRange(view.year, view.month - 1);
  const nextStart = addDays(range.end, 1);
  const canNext = (!max || nextStart <= max) && !!toBS(nextStart);
  const days = daysBetween(range.start, range.end) + 1;
  const { y, m, d } = parseISO(range.start);
  const lead = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const allowed = (iso: ISODate) => !max || iso <= max;

  return (
    <div className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!prev}
          onClick={() => shift(-1)}
          className="grid h-11 w-11 place-items-center rounded-full border border-input hover:border-foreground disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <div className="text-center" aria-live="polite">
          <h2 className="font-display text-[1.75rem] leading-none">
            {BS_MONTHS[view.month - 1]} {view.year}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {shortAD(range.start)} – {shortAD(range.end)} {parseISO(range.end).y}
          </p>
        </div>
        <button
          type="button"
          aria-label="Next month"
          disabled={!canNext}
          onClick={() => shift(1)}
          className="grid h-11 w-11 place-items-center rounded-full border border-input hover:border-foreground disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden="true" />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const iso = addDays(range.start, i);
          const chosen = iso === value;
          return (
            <button
              key={iso}
              type="button"
              disabled={!allowed(iso)}
              aria-pressed={chosen}
              aria-label={`${formatBS(iso)}, ${formatLong(iso)}`}
              onClick={() => onPick(iso)}
              className={`flex aspect-square flex-col items-center justify-center rounded-lg ${
                chosen ? 'bg-primary text-primary-foreground' : 'hover:bg-card'
              } disabled:pointer-events-none disabled:opacity-40`}
            >
              <span className={`text-base leading-tight ${iso === today ? 'font-semibold underline underline-offset-2' : ''}`}>
                {i + 1}
              </span>
              <span className={`text-[10px] leading-none ${chosen ? '' : 'text-muted-foreground'}`}>{parseISO(iso).d}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className="btn-quiet" disabled={!allowed(today)} onClick={() => onPick(today)}>
          Today
        </button>
        <button type="button" onClick={close} className="btn-quiet px-4">
          <X aria-hidden="true" className="h-4 w-4" />
          Close
        </button>
      </div>
    </div>
  );
}
