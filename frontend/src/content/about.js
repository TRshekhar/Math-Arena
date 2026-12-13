// Tokens like {{brand.name}} are filled from config/site.js.
export const about = {
  eyebrow: 'About us',
  title: 'Quizzes and competitions, run live.',
  paragraphs: [
    '{{brand.name}} is a quiz and competition platform built by {{operator.name}}, {{operator.descriptor}}.',
    'Host on one screen, or let players join from their own phones.',
  ],
  points: [
    { title: 'Create', text: 'Build quizzes and assessments.' },
    { title: 'Compete', text: 'Run contests with timed questions.' },
    { title: 'Review', text: 'See scores, rankings and results.' },
  ],
  cta: { signup: 'Create an account', contact: 'Contact us' },
};
