import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { canUse, limitOf, levelName } from '../utils/entitlements';
import { getProfile } from '../services/profile';

// can('insights'), limit('dailyContests'), level
export function useEntitlements() {
  const { user } = useAuth();
  const ent = user?.entitlements;
  return { can: (feature) => canUse(ent, feature), limit: (key) => limitOf(ent, key), level: levelName(ent), entitlements: ent };
}

// Once per visit: pick up the current role and access level (they can change after sign-in) from GET /api/profile.
export function useSyncAccess() {
  const { user, updateProfile } = useAuth();
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    getProfile()
      .then((fresh) => {
        if (!live || !fresh) return;
        const next = {};
        if (fresh.role !== undefined) next.role = fresh.role;
        if (fresh.entitlements !== undefined) next.entitlements = fresh.entitlements;
        if (Object.keys(next).length) updateProfile(next);
      })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);
}
