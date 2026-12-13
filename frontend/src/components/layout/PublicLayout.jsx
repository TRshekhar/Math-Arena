import Header from './Header.jsx';
import Footer from './Footer.jsx';
import PageTransition from './PageTransition.jsx';

// Landing, About, Contact, Terms, Privacy, Log in and Sign up.
export default function PublicLayout() {
  return (
    <>
      <Header variant="public" />
      <main className="flex-1">
        <PageTransition />
      </main>
      <Footer />
    </>
  );
}
