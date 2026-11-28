import { categoryLabel, type CategoryId } from '../../lib/categories';
import { rs, rsWhole } from '../../lib/money';

export interface CategoryRow {
  category: CategoryId;
  amount: number;
  /** What this category usually costs by this point in the month; null when there is no history yet. */
  usual: number | null;
  /** Rent & bills kept outside the budget. */
  outside: boolean;
}

/** Ranked horizontal bars, one hue, largest first; each row carries its own figures. */
export function CategoryBars({ rows }: { rows: CategoryRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.amount));
  const budgeted = rows.filter((r) => !r.outside).reduce((s, r) => s + r.amount, 0);
  return (
    <ul className="mt-3">
      {rows.map((r) => {
        const delta = r.usual === null ? null : r.amount - r.usual;
        const versus =
          delta === null
            ? ''
            : Math.abs(delta) < 50
              ? ' · about usual'
              : ` · ${rsWhole(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'} than usual`;
        return (
          <li key={r.category} className="py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span>{categoryLabel(r.category)}</span>
              <span className="tnum font-semibold">{rs(Math.round(r.amount))}</span>
            </div>
            <div className="mt-1.5 h-2" aria-hidden="true">
              <div className="h-full rounded-r-[4px] bg-primary" style={{ width: `${(r.amount / max) * 100}%`, minWidth: 2 }} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {r.outside
                ? 'Outside the budget'
                : `${budgeted > 0 ? Math.round((r.amount / budgeted) * 100) : 0}% of the month${versus}`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
