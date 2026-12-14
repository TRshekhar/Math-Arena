import { NavLink, useLocation } from 'react-router-dom';
import Container from '../ui/Container.jsx';
import Logo from '../ui/Logo.jsx';
import Button from '../ui/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { appNav, publicNav, visibleItems } from '../../config/navigation';
import { ROUTES } from '../../config/routes';
import { landingFor } from '../../utils/landingFor';
import { initialsOf } from '../../utils/validators';
import { useEntitlements } from '../../hooks/useEntitlements';
import { admin } from '../../content/admin.js';
import { cn } from '../../utils/cn';

const linkBase = 'whitespace-nowrap rounded-md px-3 py-2 text-sm no-underline';

function AppNav() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { can } = useEntitlements();
  const items = visibleItems(appNav).filter((item) => item.to !== ROUTES.insights || can('insights'));
  if (user?.role === 'super_admin') items.push({ label: admin.navLabel, to: ROUTES.admin });
  return (
    <nav
      aria-label="Main"
      className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto px-1 md:order-2 md:mx-0 md:w-auto md:px-0"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => {
            const active = item.to === ROUTES.start ? pathname.startsWith('/contest') : item.to === ROUTES.admin ? pathname.startsWith('/admin') : isActive;
            return cn(linkBase, active ? 'bg-action-soft font-semibold text-action' : 'font-medium hover:bg-alt');
          }}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function Header({ variant = 'public' }) {
  const { user } = useAuth();
  const isApp = variant === 'app';

  return (
    <header className="sticky top-[env(safe-area-inset-top,0px)] z-20 border-b border-line bg-page">
      <Container className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
        <div className="order-1">
          <Logo to={isApp ? ROUTES.home : ROUTES.landing} />
        </div>

        {isApp ? (
          <>
            <AppNav />
            <div className="order-2 md:order-3">
              <NavLink
                to={ROUTES.profile}
                aria-label="Your profile"
                className="grid h-9 w-9 place-items-center rounded-md bg-action font-mono text-xs font-semibold text-white no-underline"
              >
                {initialsOf(user?.name)}
              </NavLink>
            </div>
          </>
        ) : (
          <div className="order-2 flex items-center gap-1.5">
            <nav aria-label="Main" className="hidden sm:flex">
              {publicNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(linkBase, isActive ? 'bg-action-soft font-semibold text-action' : 'font-medium hover:bg-alt')
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            {user ? (
              <Button to={landingFor(user)}>Open app</Button>
            ) : (
              <>
                <Button to={ROUTES.login} variant="text">
                  Log in
                </Button>
                <Button to={ROUTES.signup}>Sign up</Button>
              </>
            )}
          </div>
        )}
      </Container>
    </header>
  );
}
