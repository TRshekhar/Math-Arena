// Every word on the landing page. Facts like the brand name come from config/site.js.
export const landing = {
  headline: 'Live quiz contests.',
  subline: 'Host a round. Everyone plays. Scores update live.',

  cta: {
    web: 'Continue on web',
    download: 'Download app',
  },

  downloadMenu: {
    yourSystem: 'Your system',
    comingSoon: 'Coming soon',
    systems: [
      { key: 'windows', label: 'Windows' },
      { key: 'macos', label: 'macOS' },
      { key: 'linux', label: 'Linux' },
    ],
  },

  strip: [
    { icon: 'screen', label: 'One screen' },
    { icon: 'phones', label: 'Many phones' },
    { icon: 'chart', label: 'Live scores' },
  ],

  // The sample round shown in the hero. The real scoring lives in the Arena phase.
  round: {
    badge: 'Live round',
    seconds: 15,
    question: 'Which structure gives O(1) average lookup by key?',
    options: ['Linked list', 'Hash table', 'Binary heap', 'Stack'],
    answerIndex: 1,
    basePoints: 100,
    bonusPerSecond: 5,
    resetAfterMs: 3200,
    text: {
      correct: 'Correct',
      wrong: 'Not quite.',
      timeUp: 'Time is up.',
      answer: 'Answer:',
      points: 'pts',
    },
  },
};
