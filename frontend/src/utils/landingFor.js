import { ROUTES } from '../config/routes';

// Where a person lands after signing in: a super admin opens the admin dashboard, everyone else opens Home.
// The role comes back with the login reply (and is refreshed from GET /api/profile).
export const landingFor = (user) => (user?.role === 'super_admin' ? ROUTES.admin : ROUTES.home);
