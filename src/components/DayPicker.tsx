import { CalendarDays, ChevronDown } from 'lucide-react';
import { dayLabel, formatBS, type ISODate } from '../lib/dates';

/** Which day new entries go to. Looks like a chip; the native date picker sits on top of it. */
export function DayPicker({ date, today, onChange }: { date: ISODate; today: ISODate; onChange: (date: ISODate) => void }) {
  const isToday = date === today;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label
        className={`relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${
          isToday ? 'border-input text-foreground' : 'border-primary bg-primary text-primary-foreground'
        }`}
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
      {!isToday && (
        <button type="button" onClick={() => onChange(today)} className="text-sm font-semibold underline underline-offset-4">
          Back to today
        </button>
      )}
    </div>
  );
}
