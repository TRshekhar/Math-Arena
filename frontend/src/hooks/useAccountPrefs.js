import { useCallback, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { readAccount, writeAccount } from '../utils/accountPrefs';

// [prefs, update(patch)] for the signed-in organiser (see utils/accountPrefs.js).
export function useAccountPrefs() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState(() => readAccount(user));
  const update = useCallback((patch) => setPrefs(writeAccount(user, patch)), [user]);
  return [prefs, update];
}
