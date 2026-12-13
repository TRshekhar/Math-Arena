import Button from './Button.jsx';

// What to show while data loads, when it fails, or when there is nothing yet.
export function Loading({ label = 'Loading…' }) {
  return (
    <p role="status" className="rounded-lg border border-line bg-surface px-5 py-8 text-center text-muted">
      {label}
    </p>
  );
}

export function ErrorBlock({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg bg-danger-soft px-5 py-4 text-danger">
      <p>{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Empty({ children, action }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line bg-surface px-5 py-8">
      <p className="text-muted">{children}</p>
      {action}
    </div>
  );
}
