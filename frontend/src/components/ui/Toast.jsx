import { cn } from '../../utils/cn';

// Short message at the bottom of the screen. Controlled by ToastProvider.
export default function Toast({ message, visible }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-none fixed left-1/2 z-40 max-w-[min(92vw,460px)] -translate-x-1/2 rounded-md bg-ink px-4 py-3 font-medium text-white transition-all duration-200 bottom-[calc(16px+env(safe-area-inset-bottom,0px))]',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
      )}
    >
      {message}
    </div>
  );
}
