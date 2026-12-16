/*
  CENTRAL MANAGEMENT: the single source of truth for facts about Medhavega.
  Edit values here and every page, the footer, the sign up form and the
  Terms and Privacy text update together.

  Empty values ('') show as "[add contact.supportEmail]" style markers in the
  text, and in development a banner lists what is still missing.
*/
export const site = {
  brand: {
    name: 'Medhavega',
    tagline: 'Live quiz contests.',
  },

  operator: {
    name: 'Om Prakash',
    role: 'Independent Developer',
    descriptor: 'an independent developer based in India',
    entityStatus: 'not operated by a registered company or corporate entity',
  },

  country: 'India',

  contact: {
    supportEmail: 'omprakashshekhar2@gmail.com',
    privacyEmail: 'omprakashshekhar2@gmail.com',
    phone: '+919060146570',
    postalAddress: '', // optional: for formal notices if required
  },

  legal: {
    effectiveDate: '2026-12-16', // format YYYY-MM-DD
    lastUpdated: '2026-12-16', // format YYYY-MM-DD
    // Saved with each sign up. Change it whenever Terms or Privacy change.
    version: '2026-12-16',
  },

  // Desktop app downloads. An empty link shows "Coming soon".
  downloads: {
    windows: '',
    macos: '',
    linux: '',
  },

  // Fill these in once you know them. They appear in the Privacy Policy.
  processors: [
    // { name: 'Example Hosting', purpose: 'Hosting and database', location: 'India' },
  ],
  retention: [
    // { data: 'Account details', period: 'Until the account is closed' },
  ],
};

// Fields that must be filled before the legal pages can go live.
export const requiredFields = [
  'contact.supportEmail',
  'contact.privacyEmail',
  'contact.phone',
  'legal.effectiveDate',
  'legal.lastUpdated',
];
