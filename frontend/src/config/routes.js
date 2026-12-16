// Every path in the app. Never type a path by hand elsewhere.
export const ROUTES = {
  landing: '/',
  login: '/login',
  signup: '/signup',
  forgot: '/forgot-password',
  about: '/about',
  contact: '/contact',
  terms: '/terms',
  privacy: '/privacy',

  home: '/home',
  profile: '/profile',
  settings: '/settings',
  history: '/history',
  historyItem: (id) => `/history/${id}`,
  historyPattern: '/history/:id',
  insights: '/insights',
  plans: '/plans',

  start: '/contest/start',
  dashboard: '/contest/dashboard',
  scan: '/contest/scan',
  arena: '/arena',

  admin: '/admin',
  adminFunnel: '/admin/funnel',
  adminContestants: '/admin/contestants',
  adminHealth: '/admin/health',
  adminErrors: '/admin/errors',
  adminLive: '/admin/live',
};
