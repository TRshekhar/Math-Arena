import Container from '../components/ui/Container.jsx';
import Button from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ROUTES } from '../config/routes';
import { usePageTitle } from '../hooks/usePageTitle';

export default function NotFoundPage() {
  usePageTitle('Page not found');
  const { user } = useAuth();

  return (
    <Container className="flex flex-col items-start gap-4 py-20">
      <span className="eyebrow">404</span>
      <h1 className="text-[clamp(2rem,5vw,3rem)]">Page not found.</h1>
      <p className="text-muted">The address may be wrong, or the page has moved.</p>
      <Button to={user ? ROUTES.home : ROUTES.landing}>{user ? 'Go to home' : 'Go to the start'}</Button>
    </Container>
  );
}
