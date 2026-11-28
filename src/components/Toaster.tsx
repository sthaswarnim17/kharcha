import { dismissToast, holdToast, releaseToast, useToast } from '../lib/toast';

/** The live region is always present, so screen readers announce each new toast. */
export function Toaster() {
  const toast = useToast();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 md:bottom-6"
    >
      {toast && (
        <div
          key={toast.id}
          className="toast-in pointer-events-auto flex max-w-md items-center gap-2 rounded-full bg-foreground py-1.5 pl-5 pr-1.5 text-background shadow-lg"
          onMouseEnter={holdToast}
          onMouseLeave={releaseToast}
          onFocus={holdToast}
          onBlur={releaseToast}
        >
          <span className="py-1.5 text-[0.9375rem]">{toast.message}</span>
          {toast.action ? (
            <button
              type="button"
              className="h-10 shrink-0 rounded-full px-4 font-semibold underline underline-offset-4"
              onClick={() => {
                toast.action?.run();
                dismissToast();
              }}
            >
              {toast.action.label}
            </button>
          ) : (
            <span className="w-3" />
          )}
        </div>
      )}
    </div>
  );
}
