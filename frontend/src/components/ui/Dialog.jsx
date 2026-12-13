import { useEffect, useRef } from 'react';
import { cn } from '../../utils/cn';

// A pop-up window. Closes with the X, the Esc key, or a click on the dim area.
// It uses the browser's own <dialog>, so focus stays inside while it is open.
export default function Dialog({ open, onClose, title, closeLabel = 'Close', wide = false, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();

    // Stop the page behind from scrolling while the pop-up is open.
    if (open) {
      const previous = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      return () => {
        document.documentElement.style.overflow = previous;
      };
    }
    return undefined;
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      aria-label={title}
      className={cn(
        'm-auto max-h-[92vh] w-[calc(100%-2rem)] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-ink/50',
        wide ? 'max-w-3xl' : 'max-w-2xl',
      )}
    >
      {open && (
        <div className="flex max-h-[92vh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-lg">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-2xl leading-none text-muted hover:bg-alt hover:text-ink"
            >
              ×
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        </div>
      )}
    </dialog>
  );
}
