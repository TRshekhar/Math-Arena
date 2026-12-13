import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Switch from '../../components/ui/Switch.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../hooks/useToast';
import { usePageTitle } from '../../hooks/usePageTitle';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useAccountPrefs } from '../../hooks/useAccountPrefs';
import { usualParts } from '../../utils/accountPrefs';
import { sfx } from '../../lib/sound';
import { app } from '../../content/app.js';
import { contact } from '../../content/contact.js';
import { ROUTES } from '../../config/routes';

const copy = app.settings;

export default function SettingsPage() {
  usePageTitle('Settings');
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  // The Arena phase will read these same values.
  const [prefs, setPrefs] = usePersistentState('bb_settings', { sound: true, reveal: true });
  const [account, updateAccount] = useAccountPrefs();
  const usual = usualParts(account);

  function change(key) {
    return (value) => {
      setPrefs({ [key]: value });
      toast(copy.saved);
    };
  }

  // The same choice as the muted flag the button sounds read.
  function changeSound(value) {
    setPrefs({ sound: value });
    sfx.setMuted(!value);
    toast(copy.saved);
  }

  function changeRemember(value) {
    updateAccount({ remember: value });
    toast(copy.saved);
  }

  function clearSaved() {
    updateAccount({ defaults: null, lastMode: null, testTimer: null });
    toast(copy.forget.cleared);
  }

  function onLogout() {
    logout();
    toast(copy.loggedOut);
    navigate(ROUTES.landing);
  }

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
      <Container>
        <Card className="max-w-[720px] divide-y divide-line px-5 py-1">
          <Switch id="set-sound" label={copy.sound.label} hint={copy.sound.hint} checked={prefs.sound} onChange={changeSound} />
          <Switch id="set-reveal" label={copy.reveal.label} hint={copy.reveal.hint} checked={prefs.reveal} onChange={change('reveal')} />
          <Switch id="set-remember" label={copy.remember.label} hint={copy.remember.hint} checked={account.remember} onChange={changeRemember} />
          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <p className="font-semibold">{copy.forget.label}</p>
              <p className="text-sm text-muted">{usual ? app.home.continue.usualText(usual) : copy.forget.none}</p>
            </div>
            <Button variant="ghost" onClick={clearSaved} disabled={!usual && !account.testTimer}>
              {copy.forget.action}
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <p className="font-semibold">{copy.closure.label}</p>
              <p className="text-sm text-muted">{copy.closure.hint}</p>
            </div>
            <Button
              to={`${ROUTES.contact}?topic=${encodeURIComponent(contact.topics.find((t) => t === 'Account closure'))}`}
              variant="ghost"
            >
              {copy.closure.action}
            </Button>
          </div>
          <div className="py-4">
            <Button variant="danger" onClick={onLogout}>
              {copy.logout}
            </Button>
          </div>
        </Card>
      </Container>
    </>
  );
}
