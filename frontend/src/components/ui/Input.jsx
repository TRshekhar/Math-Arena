import { useState } from 'react';
import { cn } from '../../utils/cn';

const control =
  'w-full rounded-md border-[1.5px] bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 focus:border-action';

function Field({ id, label, error, hint, className, children }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-sm text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function aria(id, error) {
  return error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {};
}

// Every control needs a unique id, which also links its label and error message.
export function Input({ id, label, error, hint, className, ...rest }) {
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <input id={id} className={cn(control, error ? 'border-danger' : 'border-line')} {...aria(id, error)} {...rest} />
    </Field>
  );
}

export function Textarea({ id, label, error, hint, className, ...rest }) {
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <textarea
        id={id}
        rows={5}
        className={cn(control, 'min-h-28 resize-y', error ? 'border-danger' : 'border-line')}
        {...aria(id, error)}
        {...rest}
      />
    </Field>
  );
}

export function Select({ id, label, error, hint, className, children, ...rest }) {
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <select id={id} className={cn(control, error ? 'border-danger' : 'border-line')} {...aria(id, error)} {...rest}>
        {children}
      </select>
    </Field>
  );
}

// Checkbox with a label. `children` can hold links, so it is not a plain string prop.
export function Checkbox({ id, error, children, ...rest }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-2.5">
        <input id={id} type="checkbox" className="mt-1 h-4 w-4 shrink-0" {...aria(id, error)} {...rest} />
        <label htmlFor={id} className="text-sm leading-relaxed">
          {children}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// Password field with a Show / Hide button. Labels come from the caller so text stays central.
export function PasswordInput({ id, label, error, hint, className, showLabel = 'Show', hideLabel = 'Hide', ...rest }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={cn(control, 'pr-16', error ? 'border-danger' : 'border-line')}
          {...aria(id, error)}
          {...rest}
        />
        <button
          type="button"
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm px-2 py-1 font-mono text-xs font-semibold text-action hover:bg-action-soft"
        >
          {visible ? hideLabel : showLabel}
        </button>
      </div>
    </Field>
  );
}
