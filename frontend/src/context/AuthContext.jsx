import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onSessionExpired } from '../services/api.js';
import * as authService from '../services/auth.js';
import { site } from '../config/site.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.loadSession());

  const start = useCallback((nextUser) => {
    // Never report success without a user, or the page would say "Signed in" and stay put.
    if (!nextUser || typeof nextUser !== 'object') {
      throw new Error('Signed in, but no user details came back. Check src/services/auth.js.');
    }
    authService.saveSession(nextUser);
    setUser(nextUser);
    return nextUser;
  }, []);

  const login = useCallback(
    async (credentials) => start(await authService.login(credentials)),
    [start],
  );

  const signup = useCallback(
    async (details) => {
      const consent = { version: site.legal.version, acceptedAt: new Date().toISOString() };
      return start(await authService.signup({ ...details, consent }));
    },
    [start],
  );

  const googleLogin = useCallback(
    async (credential) => {
      const consent = { version: site.legal.version, acceptedAt: new Date().toISOString() };
      return start(await authService.googleLogin({ credential, consent }));
    },
    [start],
  );

  const logout = useCallback(() => {
    authService.clearSession();
    setUser(null);
  }, []);

  // When the refresh token no longer works, drop the session; protected pages then open Log in.
  useEffect(() => {
    onSessionExpired(() => {
      authService.clearSession();
      setUser(null);
    });
  }, []);

  const updateProfile = useCallback(
    (patch) => {
      const next = { ...user, ...patch };
      authService.saveSession(next);
      setUser(next);
    },
    [user],
  );

  const value = useMemo(
    () => ({ user, login, signup, googleLogin, logout, updateProfile }),
    [user, login, signup, googleLogin, logout, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
