import Header from './Header.jsx';
import Footer from './Footer.jsx';
import PageTransition from './PageTransition.jsx';
import { useSyncAccess } from '../../hooks/useEntitlements';

// Signed-in shell with the app navigation.
export default function AppLayout() {
  useSyncAccess();
  return (
    <>
      <Header variant="app" />
      <main className="flex-1 pb-12">
        <PageTransition />
      </main>
      <Footer />
    </>
  );
}
