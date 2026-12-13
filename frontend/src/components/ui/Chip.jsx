import { cn } from '../../utils/cn';

const tones = {
  action: 'bg-action-soft text-action',
  success: 'bg-success-soft text-success-ink',
  neutral: 'bg-alt text-muted',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
};

export default function Chip({ tone = 'action', className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm px-2 py-0.5 font-mono text-xs font-semibold',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
