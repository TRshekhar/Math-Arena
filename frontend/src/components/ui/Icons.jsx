// Small inline icons. Colors follow the current text color unless a class overrides it.
export default function Icon({ name, className = 'h-6 w-6' }) {
  const common = { viewBox: '0 0 36 36', fill: 'none', className, 'aria-hidden': true };
  switch (name) {
    case 'screen':
      return (
        <svg {...common}>
          <rect x="3" y="7" width="30" height="20" rx="3" stroke="currentColor" strokeWidth="2.5" />
          <path d="M12 32h12M18 27v5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="18" cy="17" r="3" fill="var(--color-success)" />
        </svg>
      );
    case 'phones':
      return (
        <svg {...common}>
          <rect x="3" y="10" width="9" height="17" rx="2" stroke="currentColor" strokeWidth="2.5" />
          <rect x="13.5" y="6" width="9" height="21" rx="2" stroke="currentColor" strokeWidth="2.5" />
          <rect x="24" y="10" width="9" height="17" rx="2" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="18" cy="16" r="2.2" fill="var(--color-success)" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...common}>
          <path d="M5 30V19M14 30V9M23 30V15M32 30V5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="5" r="2.5" fill="var(--color-success)" />
        </svg>
      );
    case 'download':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
        </svg>
      );
    case 'arrow-left':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      );
    default:
      return null;
  }
}
