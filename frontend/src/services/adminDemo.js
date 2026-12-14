// Sample data for the admin screens when VITE_USE_MOCK_API=true. Not real numbers.
const days = (n) => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.now() - (n - 1 - i) * 86_400_000);
  const created = 2 + ((i * 7) % 6);
  return { day: d.toISOString().slice(0, 10), created, completed: Math.max(0, created - (i % 3)), newUsers: 1 + ((i * 5) % 4) };
});
const levelRows = [
  { key: 'free', name: 'Free', description: 'Everyone starts here.', limits: { dailyContests: null, maxParticipants: null, maxQuestionsPerContest: null, questionQuota: null }, features: { contestTypes: ['test', 'versus'], deviceModes: ['single', 'multi'], resultsExport: true, writtenReview: true, insights: true, certificates: false }, users: 38 },
  { key: 'plus', name: 'Plus', description: 'More contests and questions.', limits: { dailyContests: 10, maxParticipants: null, maxQuestionsPerContest: 100, questionQuota: 500 }, features: { contestTypes: ['test', 'versus'], deviceModes: ['single', 'multi'], resultsExport: true, writtenReview: true, insights: true, certificates: true }, users: 3 },
];
const ent = (level) => ({ level: { key: level.key, name: level.name }, expiresAt: null, overridden: false, limits: { dailyContests: level.limits.dailyContests ?? 3, maxParticipants: level.limits.maxParticipants ?? 50, maxQuestionsPerContest: level.limits.maxQuestionsPerContest ?? 100, questionQuota: level.limits.questionQuota ?? 100 }, features: level.features });
const people = ['Asha Rao', 'Bilal Khan', 'Chitra Nair', 'Dev Patel', 'Esha Gupta'].map((name, i) => ({
  id: i + 1, name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, role: 'user', createdAt: new Date(Date.now() - (i + 1) * 9 * 86_400_000).toISOString(),
  contests: 6 - i, participants: (6 - i) * 14, lastContestAt: new Date(Date.now() - i * 86_400_000).toISOString(), questionCount: 20 + i * 7, questionQuota: 100,
  levelKey: i === 0 ? 'plus' : 'free', levelExpiresAt: null, overrides: {}, entitlements: ent(levelRows[i === 0 ? 1 : 0]), history: [],
}));
const matrix = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => (h >= 9 && h <= 18 && d < 5 ? (d * 3 + h) % 5 : (d + h) % 7 === 0 ? 1 : 0)));
const metrics = (k) => ({ contestsCreated: 40 * k, contestsStarted: 34 * k, contestsCompleted: 29 * k, contestsAbandoned: 3 * k, completionRate: 0.853, activeOrganizers: 12 * k, repeatOrganizers: 6 * k, returningOrganizers: 5 * k, newUsers: 21 * k, participants: 640 * k, avgParticipants: 22.1, avgDurationMinutes: 31.4, multiDeviceShare: 0.72, versusShare: 0.41 });

export const overview = async () => ({
  range: { from: '', to: '', days: 30, timezone: 'Asia/Kolkata', prior: { from: '', to: '' } },
  current: metrics(1), prior: metrics(0.8), activation: { eligible: 14, activated: 6, rate: 0.429 }, series: days(30),
  totals: { users: 41, superAdmins: 1, contests: 212, finished: 180, liveNow: 1, organizers7d: 9, organizers30d: 18, levels: levelRows.map((l) => ({ key: l.key, name: l.name, users: l.users })) },
  live: { sockets: 24, openContests: 2 },
});
export const contests = async () => ({
  range: { from: '', to: '', days: 30, timezone: 'Asia/Kolkata', prior: { from: '', to: '' } }, metrics: metrics(1),
  byStatus: [{ key: 'finished', count: 29 }, { key: 'cancelled', count: 8 }, { key: 'live', count: 1 }], byType: [{ key: 'test', count: 24 }, { key: 'versus', count: 14 }], byDeviceMode: [{ key: 'multi', count: 27 }, { key: 'single', count: 11 }],
  participantBuckets: [{ key: '1-10', count: 6 }, { key: '11-25', count: 14 }, { key: '26-50', count: 8 }, { key: '51+', count: 1 }], medianDurationMinutes: 28, avgQuestions: 14.2, heatmap: matrix,
  topOrganizers: people.map((p) => ({ id: p.id, name: p.name, email: p.email, contests: p.contests, completed: p.contests - 1, participants: p.participants })),
});
export const users = async ({ search, level } = {}) => {
  const items = people.filter((p) => (!search || p.name.toLowerCase().includes(search.toLowerCase())) && (!level || p.levelKey === level));
  return { items, page: 1, limit: 20, total: items.length, pages: 1 };
};
export const user = async (id) => people.find((p) => p.id === Number(id)) || people[0];
export const levels = async () => ({ items: levelRows });
