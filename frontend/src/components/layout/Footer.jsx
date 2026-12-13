import { Link } from 'react-router-dom';
import Container from '../ui/Container.jsx';
import { footerNav } from '../../config/navigation';
import { site } from '../../config/site';

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-line">
      <Container className="flex flex-wrap items-center justify-between gap-4 py-6">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {footerNav.map((item) => (
            <Link key={item.to} to={item.to} className="font-medium text-muted no-underline hover:text-ink hover:underline">
              {item.label}
            </Link>
          ))}
        </nav>
        <small className="font-mono text-xs text-muted">
          © {new Date().getFullYear()} {site.brand.name}
        </small>
      </Container>
    </footer>
  );
}
