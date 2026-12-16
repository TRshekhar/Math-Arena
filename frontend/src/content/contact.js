export const contact = {
  eyebrow: 'Contact us',
  title: 'Get in touch.',
  subtitle: 'Send a message or write to us directly.',
  topics: [
    'General question',
    'Report a bug',
    'Privacy request',
    'Account closure',
    'Feature request',
  ],
  labels: {
    name: 'Name',
    email: 'Email',
    topic: 'Topic',
    message: 'Message',
    send: 'Send message',
    emailCard: 'Email us',
    privacyCard: 'Privacy requests',
    phoneCard: 'Call us',
    copy: 'Copy',
  },
  errors: {
    email: 'Add the email address we should reply to.',
    message: 'Write at least a sentence so we can help.',
  },
  toast: {
    // Replace with a real API call when the backend has a contact route.
    notConnected: 'Sending is not connected yet, so this message was not sent.',
    copied: 'Address copied.',
    copyFailed: 'Select the address and copy it.',
  },
};
