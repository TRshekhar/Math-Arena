import { useLocation } from 'react-router-dom';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import PageTransition from './PageTransition.jsx';
import ErrorBoundary from '../ui/ErrorBoundary.jsx';
import { useSyncAccess } from '../../hooks/useEntitlements';

// Signed-in shell with the app navigation.
export default function AppLayout() {
  const { pathname } = useLocation();
  useSyncAccess();
  return (
    <>
      <Header variant="app" />
      <main className="flex-1 pb-12">
        <ErrorBoundary resetKey={pathname}>
          <PageTransition />
        </ErrorBoundary>
      </main>
      <Footer />
    </>
  );
}
