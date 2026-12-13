import { ROUTES } from './routes';
import { features } from './features';

// Items with a `feature` key only show while that flag is on.
export const publicNav = [
  { label: 'About', to: ROUTES.about },
  { label: 'Contact', to: ROUTES.contact },
];

export const appNav = [
  { label: 'Home', to: ROUTES.home },
  { label: 'Create contest', to: ROUTES.start },
  { label: 'History', to: ROUTES.history },
  { label: 'Insights', to: ROUTES.insights },
  { label: 'Plans', to: ROUTES.plans, feature: 'subscriptions' },
  { label: 'Profile', to: ROUTES.profile },
  { label: 'Settings', to: ROUTES.settings },
];

export const footerNav = [
  { label: 'About us', to: ROUTES.about },
  { label: 'Contact us', to: ROUTES.contact },
  { label: 'Terms & Conditions', to: ROUTES.terms },
  { label: 'Privacy Policy', to: ROUTES.privacy },
];

export function visibleItems(items) {
  return items.filter((item) => !item.feature || features[item.feature]);
}
