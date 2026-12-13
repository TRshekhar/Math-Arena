import { Link } from 'react-router-dom';
import { site } from '../../config/site';
import { ROUTES } from '../../config/routes';

export function LogoMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="#1E3A8A" />
      <path d="M15.5 4 8 15.5h5L12 24l8-12h-5.2z" fill="#FFFFFF" />
      <circle cx="21.5" cy="7" r="2.2" fill="#0D9488" />
    </svg>
  );
}

export default function Logo({ to = ROUTES.landing }) {
  return (
    <Link
      to={to}
      aria-label={`${site.brand.name} home`}
      className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-ink no-underline"
    >
      <LogoMark />
      {site.brand.name}
    </Link>
  );
}
