import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { localISO, type ISODate } from './dates';
import { db, type Entry } from './db';
import { settingsFrom, type Settings } from './settings';

/** Today's date, kept current across midnight and when the app comes back from the background. */
export function useToday(): ISODate {
  const [today, setToday] = useState(localISO);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => setToday(localISO());
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => {
        sync();
        schedule();
      }, next.getTime() - now.getTime());
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return today;
}

export function useSettings(): Settings | undefined {
  const rows = useLiveQuery(() => db.settings.toArray(), []);
  return useMemo(() => (rows ? settingsFrom(rows) : undefined), [rows]);
}

/** Every entry. A few thousand rows load in a few milliseconds, so screens filter in memory. */
export function useEntries(): Entry[] | undefined {
  return useLiveQuery(() => db.entries.toArray(), []);
}

export const byNewest = (a: Entry, b: Entry) =>
  a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1;
