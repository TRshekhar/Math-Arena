import LegalPage from './LegalPage.jsx';
import { privacy } from '../../content/legal';
import { ROUTES } from '../../config/routes';

export default function PrivacyPage() {
  return <LegalPage doc={privacy} other={{ label: 'Read the Terms of Service', to: ROUTES.terms }} />;
}
