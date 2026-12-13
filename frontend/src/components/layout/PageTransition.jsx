import { Outlet, useLocation } from 'react-router-dom';

// Fades and lifts each page in when the route changes.
// The key makes React mount a fresh wrapper per path, which replays the CSS animation.
// Motion is switched off for people who prefer reduced motion (see global.css).
export default function PageTransition() {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="page-enter">
      <Outlet />
    </div>
  );
}
