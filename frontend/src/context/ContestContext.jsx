import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { readAccount } from '../utils/accountPrefs';
import { contest as contestContent } from '../content/contest.js';

const ContestContext = createContext(null);

// Holds the contest setup chosen on Create contest and Dashboard.
// The Arena phase will read this to start the real contest.
// Contest settings with their starting values (see content/contest.js, dashboard.setup).
const defaultSetup = {
  contestType: 'test',
  pin: '',
  maxParticipants: String(contestContent.dashboard.setup.playerLimits.default),
  teamSize: String(contestContent.dashboard.setup.teamLimits.default),
  teamNames: [...contestContent.dashboard.setup.teamDefaults],
  otherTeamCanAnswer: true,
  lockTeammates: true,
  autoAdvance: true,
  smartGrading: true, // written answers: accept spelling slips, 7 for seven, word order
};

export function ContestProvider({ children }) {
  const { user } = useAuth();
  const [mode, setMode] = useState('single'); // 'single' | 'multi'
  const [seconds, setSeconds] = useState(contestContent.defaultSeconds);
  const [category, setCategory] = useState(contestContent.categories[0]);
  const [name, setName] = useState('');
  const [questionIds, setQuestionIds] = useState([]); // chosen questions, in the order they will be asked
  const [setup, setSetup] = useState(defaultSetup);
  const [created, setCreated] = useState(null); // the contest saved on the server: { id, name, joinCode }

  // Once per sign-in, new contests start with the settings this organiser used last time (never the PIN or name).
  const accountId = user?.id ?? user?.email ?? null;
  useEffect(() => {
    if (accountId === null) return;
    const prefs = readAccount(user);
    if (!prefs.remember) return;
    if (prefs.defaults) setSetup((current) => ({ ...current, ...prefs.defaults, pin: current.pin }));
    if (prefs.lastMode) setMode(prefs.lastMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId]);

  const value = useMemo(
    () => ({
      mode, setMode, seconds, setSeconds, category, setCategory,
      name, setName, questionIds, setQuestionIds, setup, setSetup, created, setCreated,
    }),
    [mode, seconds, category, name, questionIds, setup, created],
  );

  return <ContestContext.Provider value={value}>{children}</ContestContext.Provider>;
}

export function useContest() {
  return useContext(ContestContext);
}
