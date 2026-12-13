/*
  Feature switches. Flip a value here to show or hide a feature everywhere.
  Keep these in step with the Terms and Privacy Policy.
*/
export const features = {
  // Terms section 9 says there is no paid plan. Turn on only when payments exist
  // and the Terms are updated.
  subscriptions: false,

  // Shows the Download app menu on the landing page.
  downloads: true,

  // Privacy section 6: no children's data until consent safeguards exist.
  // While false, sign up asks the user to confirm they are 18 or older.
  childAccounts: false,

  // Google pop-up sign-in on Log in and Sign up. Also needs VITE_GOOGLE_CLIENT_ID and
  // the POST /auth/google route on the backend.
  oauth: true,

  // The live contest screen. Single-device Versus runs in the app; multi-device needs the socket events.
  arena: true,
};
