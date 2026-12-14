import { Link } from 'react-router-dom';
import Container from './Container.jsx';
import { useEntitlements } from '../../hooks/useEntitlements';
import { admin } from '../../content/admin.js';
import { ROUTES } from '../../config/routes';

// Shown instead of a page the user's access level does not include.
export default function LockedFeature() {
  const { level } = useEntitlements();
  return (
    <Container className="pt-10">
      <div className="max-w-md rounded-lg border border-line bg-surface p-6">
        <h1 className="text-2xl">{admin.locked.title}</h1>
        <p className="mt-2 text-muted">{admin.locked.body(level)}</p>
        <Link to={ROUTES.home} className="mt-4 inline-block font-semibold text-action">{admin.locked.home}</Link>
      </div>
    </Container>
  );
}
