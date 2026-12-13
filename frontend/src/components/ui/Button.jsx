import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { sfx } from '../../lib/sound';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md border-[1.5px] font-semibold leading-tight no-underline transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-55';

const variants = {
  primary: 'border-action bg-action text-white hover:border-action-hover hover:bg-action-hover',
  outline: 'border-action bg-surface text-action hover:bg-action-soft',
  ghost: 'border-line bg-transparent text-ink hover:bg-alt',
  text: 'border-transparent bg-transparent text-ink hover:bg-alt',
  success: 'border-success bg-success text-ink hover:border-success-hover hover:bg-success-hover',
  danger: 'border-danger bg-surface text-danger hover:bg-danger-soft',
  light: 'border-surface bg-surface text-action hover:bg-action-soft',
};

const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2.5 text-[0.95rem]',
  lg: 'px-6 py-3.5 text-base',
};

/*
  <Button>                      a button
  <Button to="/login">          a router link styled as a button
  <Button href="https://...">   an external link styled as a button
*/
export default function Button({
  variant = 'primary',
  size = 'md',
  to,
  href,
  className,
  children,
  type = 'button',
  sound, // name of a sound to play on click: 'start' | 'on' | 'off' | 'tap' | 'success' | 'end'
  onClick,
  ...rest
}) {
  const click = sound ? (event) => { if (!event.currentTarget.disabled) sfx.play(sound); if (onClick) onClick(event); } : onClick;
  const classes = cn(base, variants[variant], sizes[size], className);
  if (to) {
    return (
      <Link to={to} className={classes} onClick={click} {...rest}>
        {children}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes} onClick={click} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <button type={type} className={classes} onClick={click} {...rest}>
      {children}
    </button>
  );
}
