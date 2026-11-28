import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { categoryLabel } from '../lib/categories';
import { formatDate } from '../lib/dates';
import { FriendlyError } from '../lib/errors';
import type { ImportPreview } from '../lib/importer';
import { num, rs } from '../lib/money';
import { showToast, type ToastAction } from '../lib/toast';

type ImportState =
  | { step: 'idle' }
  | { step: 'reading' }
  | { step: 'preview'; preview: ImportPreview }
  | { step: 'saving'; preview: ImportPreview }
  | { step: 'error'; message: string };

/**
 * Choose a file → see what is in it → import. Used on Today, Insights and Settings, so the
 * Excel history is one tap away wherever it is missing. Nothing is saved until Import.
 */
export function ImportPanel({
  buttonLabel = 'Choose a file',
  primary = false,
  afterImport,
}: {
  buttonLabel?: string;
  primary?: boolean;
  /** An extra action on the "Imported" toast, such as opening Insights. */
  afterImport?: ToastAction;
}) {
  const [state, setState] = useState<ImportState>({ step: 'idle' });
  const fileInput = useRef<HTMLInputElement>(null);

  async function read(file: File) {
    setState({ step: 'reading' });
    try {
      const { previewFile } = await import('../lib/importer');
      setState({ step: 'preview', preview: await previewFile(file) });
    } catch (err) {
      setState({
        step: 'error',
        message: err instanceof FriendlyError ? err.message : 'That file could not be read. Is it an .xlsx workbook?',
      });
    }
  }

  async function commit(preview: ImportPreview) {
    setState({ step: 'saving', preview });
    try {
      const { commitImport } = await import('../lib/importer');
      const added = await commitImport(preview);
      setState({ step: 'idle' });
      if (added) showToast(`Imported ${num(added)} ${added === 1 ? 'entry' : 'entries'}.`, afterImport);
      else showToast('Nothing new to import.');
    } catch {
      setState({ step: 'error', message: 'The import did not go through, and nothing was changed. Try again.' });
    }
  }

  return (
    <div>
      <input
        ref={fileInput}
        type="file"
        accept=".xlsx,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void read(file);
        }}
      />
      {state.step !== 'preview' && state.step !== 'saving' && (
        <button
          type="button"
          className={`${primary ? 'btn-primary' : 'btn-quiet'} mt-3`}
          disabled={state.step === 'reading'}
          onClick={() => fileInput.current?.click()}
        >
          <Upload aria-hidden="true" className="h-4 w-4" />
          {state.step === 'reading' ? 'Reading…' : buttonLabel}
        </button>
      )}
      {state.step === 'error' && (
        <p role="alert" className="mt-3 text-[0.9375rem] font-semibold">
          {state.message}
        </p>
      )}
      {(state.step === 'preview' || state.step === 'saving') && (
        <ImportCard
          preview={state.preview}
          saving={state.step === 'saving'}
          onConfirm={() => void commit(state.preview)}
          onCancel={() => setState({ step: 'idle' })}
        />
      )}
    </div>
  );
}

function ImportCard({
  preview: p,
  saving,
  onConfirm,
  onCancel,
}: {
  preview: ImportPreview;
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const existing = p.entries.length - p.fresh.length;
  const top = p.byCategory.slice(0, 5);
  const rest = p.byCategory.length - top.length;
  return (
    <div role="region" aria-label="Import preview" className="mt-4 rounded-xl border border-input bg-card p-4">
      <p className="font-semibold">
        {p.fileName}
        {p.sheetName && <span className="font-normal text-muted-foreground"> · {p.sheetName}</span>}
      </p>
      <p className="mt-1">
        {num(p.entries.length)} entries, {formatDate(p.first)} to {formatDate(p.last)}, {rs(p.total)} in all.
      </p>
      <ul className="mt-3 space-y-1 text-[0.9375rem]">
        {top.map((c) => (
          <li key={c.category} className="flex justify-between gap-4">
            <span>{categoryLabel(c.category)}</span>
            <span className="tnum">{rs(c.amount)}</span>
          </li>
        ))}
        {rest > 0 && (
          <li className="text-muted-foreground">
            and {rest} more {rest === 1 ? 'category' : 'categories'}
          </li>
        )}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        {p.fresh.length === 0
          ? 'Everything in this file is already in Kharcha.'
          : `${num(p.fresh.length)} new${existing ? `, ${num(existing)} already here` : ''}.`}
        {p.skipped > 0 &&
          ` ${num(p.skipped)} ${p.skipped === 1 ? 'row has' : 'rows have'} no readable date, item or amount and will be left out.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {p.fresh.length > 0 ? (
          <>
            <button type="button" className="btn-primary" disabled={saving} onClick={onConfirm}>
              {saving ? 'Importing…' : `Import ${num(p.fresh.length)} ${p.fresh.length === 1 ? 'entry' : 'entries'}`}
            </button>
            <button type="button" className="btn-quiet" disabled={saving} onClick={onCancel}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn-quiet" onClick={onCancel}>
            Done
          </button>
        )}
      </div>
    </div>
  );
}
