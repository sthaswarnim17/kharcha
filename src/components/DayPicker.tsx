import { CalendarDays, ChevronDown } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { MonthMode } from '../lib/budget';
import { dayLabel, formatBS, formatShort, type ISODate } from '../lib/dates';
import { BSCalendarSheet } from './BSCalendar';

const chip = (isToday: boolean) =>
  `relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm font-semibold ${
    isToday ? 'border-input text-foreground' : 'border-primary bg-primary text-primary-foreground'
  }`;

/**
 * Which day new entries go to. With Nepali (BS) months it opens a BS calendar; with English
 * months it is the phone's own date picker, sitting invisibly on top of the chip.
 */
export function DayPicker({
  date,
  today,
  mode,
  onChange,
}: {
  date: ISODate;
  today: ISODate;
  mode: MonthMode;
  onChange: (date: ISODate) => void;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const isToday = date === today;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {mode === 'BS' ? (
        <>
          <button
            type="button"
            aria-label={`Day these entries are for: ${isToday ? 'today, ' : ''}${formatBS(date)}`}
            className={chip(isToday)}
            onClick={() => setOpen(true)}
          >
            <CalendarDays aria-hidden="true" className="h-4 w-4" />
            <span>{isToday ? 'Today' : `${formatBS(date, false)} · ${dayLabel(date, today)}`}</span>
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          </button>
          <BSCalendarSheet
            open={open}
            value={date}
            today={today}
            max={today}
            onClose={close}
            onPick={(d) => {
              onChange(d);
              setOpen(false);
            }}
          />
        </>
      ) : (
        <label
          className={`${chip(isToday)} focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring`}
        >
          <CalendarDays aria-hidden="true" className="h-4 w-4" />
          <span>{isToday ? 'Today' : `${dayLabel(date, today)} · ${formatBS(date, false)}`}</span>
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
          <input
            type="date"
            value={date}
            max={today}
            aria-label="Day these entries are for"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onClick={(e) => {
              try {
                e.currentTarget.showPicker();
              } catch {
                // Already open, or not supported: the tap itself opens the picker.
              }
            }}
            onChange={(e) => {
              if (e.target.value) onChange(e.target.value);
            }}
          />
        </label>
      )}
      {!isToday && (
        <button type="button" onClick={() => onChange(today)} className="text-sm font-semibold underline underline-offset-4">
          Back to today
        </button>
      )}
      {!isToday && mode === 'BS' && <span className="sr-only">{formatShort(date)}</span>}
    </div>
  );
}
