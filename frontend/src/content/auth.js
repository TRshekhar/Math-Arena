// All text for Log in, Sign up and Forgot password.
export const auth = {
  minPasswordLength: 8,

  login: {
    title: 'Log in',
    submit: 'Log in',
    switchText: 'New here?',
    switchLink: 'Create an account',
    forgot: 'Forgot password?',
    success: 'Signed in.',
  },

  signup: {
    title: 'Create your account',
    submit: 'Create account',
    switchText: 'Already registered?',
    switchLink: 'Log in',
    success: 'Account created.',
    passwordHint: (n) => `At least ${n} characters.`,
  },

  forgot: {
    title: 'Reset your password',
    text: 'Enter your email and we will send a reset link.',
    submit: 'Send reset link',
    sentTitle: 'Check your email',
    // Same message whether or not the account exists, so emails cannot be probed.
    sent: (email) => `If an account exists for ${email}, a reset link is on its way.`,
    back: 'Back to log in',
  },

  fields: {
    name: 'Full name',
    email: 'Email',
    password: 'Password',
    show: 'Show',
    hide: 'Hide',
    adult: 'I am 18 or older',
    consentLead: 'I agree to the',
    consentAnd: 'and',
    terms: 'Terms of Service',
    privacy: 'Privacy Policy',
  },

  oauth: {
    google: 'Continue with Google',
    divider: 'or',
    tickFirst: 'Accept the boxes above to use Google.',
    loginNoticeLead: 'By continuing with Google you agree to the',
    missingClientId: 'Set VITE_GOOGLE_CLIENT_ID in .env to show the Google button.',
  },

  errors: {
    name: 'Enter your name.',
    email: 'Enter an email address like name@example.com.',
    password: (n) => `Use a password with at least ${n} characters.`,
    passwordRequired: 'Enter your password.',
    adult: 'You must be 18 or older to create an account.',
    consent: 'Accept the Terms and Privacy Policy to continue.',
    // Shown for server replies, by HTTP status.
    byStatus: {
      401: 'Email or password is incorrect.',
      409: 'An account with this email already exists.',
      429: 'Too many attempts. Wait a moment and try again.',
    },
  },

  demoNote: 'Demo mode: any valid email and password will work. Nothing is sent.',
};
