import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, Trash, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { removeEntries, restoreEntries, saveEdit } from '../lib/actions';
import { CATEGORIES, categoryLabel, normalizeKey, type CategoryId } from '../lib/categories';
import { formatBS, formatLong, isISODate, localISO } from '../lib/dates';
import { db, type Entry } from '../lib/db';
import { useSettings } from '../lib/hooks';
import { DEFAULT_SETTINGS } from '../lib/settings';
import { num, rs } from '../lib/money';
import { showToast } from '../lib/toast';
import { BSCalendarSheet } from './BSCalendar';

/** Edit or delete one entry, in a native modal <dialog> (focus trap and Esc for free). */
export function EditSheet({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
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
    if (entry && !dialog.open) dialog.showModal();
    else if (!entry && dialog.open) dialog.close();
  }, [entry]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close(); // a tap on the backdrop
      }}
    >
      {entry && <EditForm key={entry.id} entry={entry} close={() => ref.current?.close()} />}
    </dialog>
  );
}

function EditForm({ entry, close }: { entry: Entry; close: () => void }) {
  const [item, setItem] = useState(entry.item);
  const [amount, setAmount] = useState(String(entry.amount));
  const [category, setCategory] = useState<CategoryId>(entry.category);
  const [date, setDate] = useState(entry.date);
  const [applyToOthers, setApplyToOthers] = useState(true);
  const [error, setError] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const closeCalendar = useCallback(() => setCalendarOpen(false), []);
  const mode = useSettings()?.monthMode ?? DEFAULT_SETTINGS.monthMode;

  const key = normalizeKey(item);
  const sameItem = useLiveQuery(() => (key ? db.entries.where('key').equals(key).count() : 0), [key]) ?? 0;
  const others = Math.max(0, sameItem - (key === entry.key ? 1 : 0));
  const categoryChanged = category !== entry.category;

  async function save(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount.replace(/[,\s]/g, ''));
    if (!item.trim()) return setError('Give the item a name.');
    if (!(value > 0)) return setError('The amount has to be more than 0.');
    if (!isISODate(date)) return setError('Pick a date.');
    const result = await saveEdit(
      entry,
      { item, amount: Math.round(value * 100) / 100, date, category },
      applyToOthers && others > 0,
    );
    close();
    if (!result.remembered) return showToast('Saved.');
    const moved = result.others ? `, and ${num(result.others)} earlier ${result.others === 1 ? 'entry' : 'entries'} moved too` : '';
    showToast(`Saved. “${item.trim()}” goes to ${categoryLabel(category)} from now on${moved}.`);
  }

  async function remove() {
    await removeEntries([entry.id]);
    close();
    showToast(`Deleted ${entry.item} · ${rs(entry.amount)}`, {
      label: 'Undo',
      run: () => void restoreEntries([entry]),
    });
  }

  return (
    <form onSubmit={save} noValidate className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center justify-between">
        <h2 id="edit-title" className="text-lg font-semibold">
          Edit entry
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mr-2 grid h-11 w-11 place-items-center rounded-full hover:bg-card"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-[1fr_7.5rem] gap-3">
        <div>
          <label htmlFor="edit-item" className="text-sm font-semibold">
            Item
          </label>
          <input
            id="edit-item"
            className="field mt-1"
            value={item}
            autoComplete="off"
            onChange={(e) => {
              setItem(e.target.value);
              setError('');
            }}
          />
        </div>
        <div>
          <label htmlFor="edit-amount" className="text-sm font-semibold">
            Amount (Rs)
          </label>
          <input
            id="edit-amount"
            className="field tnum mt-1"
            inputMode="decimal"
            value={amount}
            autoComplete="off"
            onChange={(e) => {
              setAmount(e.target.value);
              setError('');
            }}
          />
        </div>
      </div>

      <div className="mt-3">
        <label htmlFor="edit-category" className="text-sm font-semibold">
          Category
        </label>
        <select
          id="edit-category"
          className="field mt-1"
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoryId)}
        >
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {categoryChanged && others > 0 && (
        <label className="mt-3 flex items-start gap-3 text-[0.9375rem]">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            checked={applyToOthers}
            onChange={(e) => setApplyToOthers(e.target.checked)}
          />
          <span>
            Also move the other {num(others)} “{item.trim()}” {others === 1 ? 'entry' : 'entries'} to{' '}
            {categoryLabel(category)}
          </span>
        </label>
      )}

      <div className="mt-3">
        <label htmlFor="edit-date" className="text-sm font-semibold">
          Date
        </label>
        {mode === 'BS' ? (
          <>
            <button
              id="edit-date"
              type="button"
              className="field mt-1 flex items-center justify-between text-left"
              onClick={() => setCalendarOpen(true)}
            >
              <span>{formatBS(date)}</span>
              <CalendarDays aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
            </button>
            <p className="mt-1 min-h-[1.25rem] text-sm text-muted-foreground">{isISODate(date) ? formatLong(date) : ''}</p>
            <BSCalendarSheet
              open={calendarOpen}
              value={date}
              today={localISO()}
              onClose={closeCalendar}
              onPick={(d) => {
                setDate(d);
                setCalendarOpen(false);
              }}
            />
          </>
        ) : (
          <>
            <input id="edit-date" type="date" className="field mt-1" value={date} onChange={(e) => setDate(e.target.value)} />
            <p className="mt-1 min-h-[1.25rem] text-sm text-muted-foreground">{formatBS(date)}</p>
          </>
        )}
      </div>

      <p role="alert" className="mt-2 min-h-[1.25rem] text-sm font-semibold">
        {error}
      </p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <button type="button" onClick={() => void remove()} className="btn-quiet px-4">
          <Trash aria-hidden="true" className="h-4 w-4" />
          Delete
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={close} className="btn-quiet">
            Cancel
          </button>
          <button type="submit" className="btn-primary">
            Save
          </button>
        </div>
      </div>
    </form>
  );
}
