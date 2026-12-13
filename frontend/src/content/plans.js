/*
  Plans screen. It stays hidden while features.subscriptions is false.
  Terms section 9 says no paid plan exists yet, so only the free tier is real.
  Set price to a string like '$6' when a paid tier is decided and the Terms are updated.
*/
export const plans = {
  eyebrow: 'Plans',
  title: 'Plans',
  subtitle: 'Paid plans are not available yet.',
  current: 'Current plan',
  unavailable: 'Not available yet',
  priceTba: 'Price to be announced',
  perMonth: '/ month',
  tiers: [
    { key: 'free', name: 'Free', price: '$0', current: true, points: ['Create and join contests', 'Contest history'] },
    { key: 'plus', name: 'Plus', price: null, current: false, points: ['More players', 'More questions'] },
    { key: 'pro', name: 'Pro', price: null, current: false, points: ['Institution tools', 'Priority support'] },
  ],
};
