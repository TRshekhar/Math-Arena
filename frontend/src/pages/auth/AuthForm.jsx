import { trackSignupStarted } from '../../services/track';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import GoogleButton from '../../components/ui/GoogleButton.jsx';
import { Checkbox, Input, PasswordInput } from '../../components/ui/Input.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../hooks/useToast';
import { auth } from '../../content/auth.js';
import { features } from '../../config/features';
import { googleClientId, useMockApi } from '../../config/env';
import { ROUTES } from '../../config/routes';
import { isEmail } from '../../utils/validators';

const MIN = auth.minPasswordLength;

// One form for both screens. mode is 'login' or 'signup'.
export default function AuthForm({ mode }) {
  const isSignup = mode === 'signup';
  const copy = auth[mode];
  const { login, signup, googleLogin } = useAuth();
  const toast = useToast();
  const formRef = useRef(null);

  const [values, setValues] = useState({ name: '', email: '', password: '', adult: false, consent: false });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  function validate() {
    const next = {};
    if (isSignup && !values.name.trim()) next.name = auth.errors.name;
    if (!isEmail(values.email)) next.email = auth.errors.email;
    if (isSignup && values.password.length < MIN) next.password = auth.errors.password(MIN);
    if (!isSignup && !values.password) next.password = auth.errors.passwordRequired;
    if (isSignup && !features.childAccounts && !values.adult) next.adult = auth.errors.adult;
    if (isSignup && !values.consent) next.consent = auth.errors.consent;
    return next;
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const next = validate();
    setErrors(next);
    setServerError('');

    if (Object.keys(next).length) {
      // Move focus to the first field that needs fixing.
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }

    setBusy(true);
    try {
      if (isSignup) {
        await signup({ name: values.name.trim(), email: values.email.trim(), password: values.password });
      } else {
        await login({ email: values.email.trim(), password: values.password });
      }
      toast(copy.success);
      // The page redirects on its own once the user is set.
    } catch (error) {
      setServerError(auth.errors.byStatus[error.status] || error.message);
      setBusy(false);
    }
  }

  // New accounts need consent, so on Sign up Google stays locked until both boxes are ticked.
  const googleReady = !isSignup || (values.consent && (features.childAccounts || values.adult));
  const showGoogle = features.oauth && Boolean(googleClientId);

  async function onGoogle(credential) {
    if (busy) return;
    setServerError('');
    setBusy(true);
    try {
      await googleLogin(credential);
      toast(copy.success);
      // The page redirects on its own once the user is set.
    } catch (error) {
      setServerError(auth.errors.byStatus[error.status] || error.message);
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="mb-6 text-[1.75rem] leading-tight">{copy.title}</h1>

      <form ref={formRef} onSubmit={onSubmit} onFocusCapture={isSignup ? trackSignupStarted : undefined} noValidate className="flex flex-col gap-4">
        {isSignup && (
          <Input
            id="signup-name"
            label={auth.fields.name}
            autoComplete="name"
            value={values.name}
            onChange={set('name')}
            error={errors.name}
          />
        )}

        <Input
          id={`${mode}-email`}
          type="email"
          label={auth.fields.email}
          autoComplete="email"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
        />

        <div className="flex flex-col gap-1.5">
          <PasswordInput
            id={`${mode}-password`}
            label={auth.fields.password}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            value={values.password}
            onChange={set('password')}
            error={errors.password}
            hint={isSignup ? copy.passwordHint(MIN) : undefined}
            showLabel={auth.fields.show}
            hideLabel={auth.fields.hide}
          />
          {!isSignup && (
            <Link to={ROUTES.forgot} className="self-end text-sm font-semibold text-action">
              {copy.forgot}
            </Link>
          )}
        </div>

        {isSignup && !features.childAccounts && (
          <Checkbox id="signup-adult" checked={values.adult} onChange={set('adult')} error={errors.adult}>
            {auth.fields.adult}
          </Checkbox>
        )}

        {isSignup && (
          <Checkbox id="signup-consent" checked={values.consent} onChange={set('consent')} error={errors.consent}>
            {auth.fields.consentLead}{' '}
            <Link to={ROUTES.terms} target="_blank" className="font-medium text-action underline">
              {auth.fields.terms}
            </Link>{' '}
            {auth.fields.consentAnd}{' '}
            <Link to={ROUTES.privacy} target="_blank" className="font-medium text-action underline">
              {auth.fields.privacy}
            </Link>
            .
          </Checkbox>
        )}

        {serverError && (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            {serverError}
          </p>
        )}

        <Button type="submit" size="lg" disabled={busy} className="w-full">
          {copy.submit}
        </Button>
      </form>

      {features.oauth && !showGoogle && import.meta.env.DEV && (
        <p className="mt-5 rounded-md bg-warn-soft px-3 py-2 text-xs text-warn">{auth.oauth.missingClientId}</p>
      )}

      {showGoogle && (
        <div className="mt-5 flex flex-col gap-2">
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line" />
            {auth.oauth.divider}
            <span className="h-px flex-1 bg-line" />
          </div>

          {googleReady ? (
            <GoogleButton
              onCredential={onGoogle}
              onError={setServerError}
              text={isSignup ? 'signup_with' : 'continue_with'}
            />
          ) : (
            <>
              <Button variant="ghost" size="lg" disabled className="w-full">
                {auth.oauth.google}
              </Button>
              <p className="text-sm text-muted">{auth.oauth.tickFirst}</p>
            </>
          )}

          {!isSignup && (
            <p className="text-xs text-muted">
              {auth.oauth.loginNoticeLead}{' '}
              <Link to={ROUTES.terms} target="_blank" className="font-medium text-action underline">
                {auth.fields.terms}
              </Link>{' '}
              {auth.fields.consentAnd}{' '}
              <Link to={ROUTES.privacy} target="_blank" className="font-medium text-action underline">
                {auth.fields.privacy}
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <p className="mt-6 text-sm text-muted">
        {copy.switchText}{' '}
        <Link to={isSignup ? ROUTES.login : ROUTES.signup} className="font-semibold text-action">
          {copy.switchLink}
        </Link>
      </p>
      {useMockApi && <p className="mt-3 text-xs text-muted">{auth.demoNote}</p>}
    </Card>
  );
}
