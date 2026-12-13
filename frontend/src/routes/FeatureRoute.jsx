import { Navigate } from 'react-router-dom';
import { features } from '../config/features';
import { ROUTES } from '../config/routes';

// Blocks a page while its flag in config/features.js is off.
export default function FeatureRoute({ flag, children }) {
  if (!features[flag]) return <Navigate to={ROUTES.home} replace />;
  return children;
}
