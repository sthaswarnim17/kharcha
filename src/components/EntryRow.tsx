import { categoryLabel } from '../lib/categories';
import type { Entry } from '../lib/db';
import { rs } from '../lib/money';

export function EntryRow({ entry, onEdit }: { entry: Entry; onEdit: (entry: Entry) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onEdit(entry)}
        className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-card"
      >
        <span className="min-w-0 flex-1">
          <span className="sr-only">Edit </span>
          <span className="block truncate">{entry.item}</span>
          <span className="block text-sm text-muted-foreground">{categoryLabel(entry.category)}</span>
        </span>
        <span className="tnum">{rs(entry.amount)}</span>
      </button>
    </li>
  );
}
