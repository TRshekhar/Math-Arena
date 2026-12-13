import Header from './Header.jsx';
import Footer from './Footer.jsx';
import PageTransition from './PageTransition.jsx';

// Signed-in shell with the app navigation.
export default function AppLayout() {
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
