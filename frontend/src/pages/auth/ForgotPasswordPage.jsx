import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { forgotPassword } from '../../services/auth';
import { auth } from '../../content/auth.js';
import { useMockApi } from '../../config/env';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { isEmail } from '../../utils/validators';

const copy = auth.forgot;

export default function ForgotPasswordPage() {
  usePageTitle('Reset password');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    if (!isEmail(email)) {
      setError(auth.errors.email);
      return;
    }
    setError('');
    setBusy(true);
    try {
      await forgotPassword({ email: email.trim() });
      setSentTo(email.trim());
    } catch (err) {
      setError(auth.errors.byStatus[err.status] || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <Card className="p-6 sm:p-8">
        {sentTo ? (
          <div className="flex flex-col gap-4" aria-live="polite">
            <h1 className="text-[1.75rem] leading-tight">{copy.sentTitle}</h1>
            <p className="text-muted">{copy.sent(sentTo)}</p>
            <Button to={ROUTES.login} variant="ghost" className="self-start">
              {copy.back}
            </Button>
          </div>
        ) : (
          <>
            <h1 className="mb-2 text-[1.75rem] leading-tight">{copy.title}</h1>
            <p className="mb-6 text-muted">{copy.text}</p>
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
              <Input
                id="forgot-email"
                type="email"
                label={auth.fields.email}
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError('');
                }}
                error={error}
              />
              <Button type="submit" size="lg" disabled={busy} className="w-full">
                {copy.submit}
              </Button>
            </form>
            <p className="mt-6 text-sm">
              <Link to={ROUTES.login} className="font-semibold text-action">
                {copy.back}
              </Link>
            </p>
            {useMockApi && <p className="mt-3 text-xs text-muted">{auth.demoNote}</p>}
          </>
        )}
      </Card>
    </AuthLayout>
  );
}
