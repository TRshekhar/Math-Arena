import { useEffect, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { ErrorBlock } from '../../components/ui/StateBlock.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../hooks/useToast';
import { useApi } from '../../hooks/useApi';
import { usePageTitle } from '../../hooks/usePageTitle';
import { getProfile, updateProfile as saveProfile } from '../../services/profile';
import { app } from '../../content/app.js';
import { ROUTES } from '../../config/routes';
import { formatDate } from '../../utils/formatDate';
import { initialsOf } from '../../utils/validators';

const copy = app.profile;

export default function ProfilePage() {
  usePageTitle('Profile');
  const { user: session, updateProfile } = useAuth();
  const toast = useToast();
  const { data: loaded, error: loadError, reload } = useApi(getProfile, [], { key: 'profile' });
  const user = session || {};

  const [name, setName] = useState(session?.name || '');
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Fill the form with the fresh profile from the server once it arrives.
  // Also refresh the saved session, so the header and other pages show the same details.
  useEffect(() => {
    if (!loaded) return;
    if (loaded.name) setName(loaded.name);
    updateProfile(loaded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  async function onSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setSaveError('');
    if (!name.trim()) {
      setNameError(copy.errors.name);
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      const saved = await saveProfile({ name: name.trim() });
      updateProfile({ ...(saved || {}), name: saved?.name || name.trim() });
      toast(copy.saved);
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const since = user.createdAt ? formatDate(String(user.createdAt).slice(0, 10)) : '';
  const hasQuota = user.questionQuota !== undefined && user.questionQuota !== null;

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
      <Container className="flex flex-col gap-4">
        {loadError && <ErrorBlock message={`${copy.loadError} ${loadError}`} onRetry={reload} />}

        <div className="grid items-start gap-5 md:grid-cols-[320px_1fr]">
          <Card className="flex flex-col gap-4">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-20 w-20 rounded-lg object-cover" />
            ) : (
              <div className="grid h-20 w-20 place-items-center rounded-lg bg-action font-display text-3xl font-extrabold text-white">
                {initialsOf(user.name)}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-xl">{user.name}</h2>
              <p className="break-words text-muted">{user.email}</p>
            </div>
            {hasQuota && (
              <p className="font-mono text-xs text-muted">
                {copy.quota}: {user.questionCount ?? 0} / {user.questionQuota}
              </p>
            )}
            {since && (
              <p className="font-mono text-xs text-muted">
                {copy.memberSince} {since}
              </p>
            )}
          </Card>

          <Card as="form" onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-6">
            <h2 className="text-lg">{copy.editTitle}</h2>
            <Input
              id="profile-name"
              label={copy.name}
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError('');
              }}
              error={nameError}
            />
            <Input id="profile-email" type="email" label={copy.email} value={user.email || ''} readOnly hint={copy.emailNote} />
            {saveError && (
              <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                {saveError}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={saving}>
                {copy.save}
              </Button>
              <Button to={ROUTES.settings} variant="ghost">
                {copy.settings}
              </Button>
            </div>
          </Card>
        </div>
      </Container>
    </>
  );
}
