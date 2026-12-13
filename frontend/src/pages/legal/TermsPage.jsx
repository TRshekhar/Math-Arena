import LegalPage from './LegalPage.jsx';
import { terms } from '../../content/legal';
import { ROUTES } from '../../config/routes';

export default function TermsPage() {
  return <LegalPage doc={terms} other={{ label: 'Read the Privacy Policy', to: ROUTES.privacy }} />;
}
