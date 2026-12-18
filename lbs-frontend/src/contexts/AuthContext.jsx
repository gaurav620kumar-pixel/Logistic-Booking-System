import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef
} from 'react';

import {
  api,
  advanceSession,
  getSessionVersion,
  revokeSession
} from '@/lib/api';

const AuthContext = createContext(undefined);

const TOKEN_KEY = 'lbs_token';
const USER_KEY = 'lbs_user';

const ALLOWED_ROLES = [
  'admin',
  'faculty',
  'staff'
];

const isValidUser = (user) => {
  return Boolean(
    user &&
    typeof user.id === 'string' &&
    user.id.trim() &&
    ALLOWED_ROLES.includes(user.role)
  );
};

export const AuthProvider = ({ children }) => {

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const [sessionId, setSessionId] = useState(
    getSessionVersion
  );

  const authVersion = useRef(0);
  const loginInProgress = useRef(false);

  // Invalidate outstanding authentication
  // and application API requests.
  const invalidateSession = useCallback(() => {

    authVersion.current += 1;

    const nextSession = advanceSession();

    setSessionId(nextSession);

    return authVersion.current;

  }, []);

  // Clear the current authentication session.
  const clearSession = useCallback(() => {

    invalidateSession();

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    setUser(null);
    setLoading(false);

  }, [invalidateSession]);

  // Save a successfully authenticated session.
  const saveSession = useCallback((data) => {

    if (
      typeof data?.token !== 'string' ||
      !data.token.trim() ||
      !isValidUser(data.user)
    ) {
      throw new Error(
        'Invalid authentication response.'
      );
    }

    invalidateSession();

    localStorage.setItem(
      TOKEN_KEY,
      data.token
    );

    localStorage.setItem(
      USER_KEY,
      JSON.stringify(data.user)
    );

    setUser(data.user);
    setLoading(false);

  }, [invalidateSession]);

  // Validate the stored token using the backend.
  const restoreSession = useCallback(async () => {

    const version = invalidateSession();

    const token = localStorage.getItem(
      TOKEN_KEY
    );

    setUser(null);
    setLoading(true);

    if (!token) {

      localStorage.removeItem(USER_KEY);

      setLoading(false);

      return;
    }

    try {

      const currentUser = await api.get(
        '/auth/me'
      );

      // Ignore outdated authentication responses.
      if (
        version !== authVersion.current ||
        localStorage.getItem(TOKEN_KEY) !== token
      ) {
        return;
      }

      if (!isValidUser(currentUser)) {

        clearSession();

        return;
      }

      localStorage.setItem(
        USER_KEY,
        JSON.stringify(currentUser)
      );

      setUser(currentUser);

    } catch (error) {

      if (
        version !== authVersion.current ||
        localStorage.getItem(TOKEN_KEY) !== token
      ) {
        return;
      }

      if (error.status === 401) {

        clearSession();

      } else {

        // Do not grant access when the stored
        // session cannot be validated.
        setUser(null);

        console.warn(
          'Unable to validate the authentication session.'
        );
      }

    } finally {

      if (version === authVersion.current) {

        setLoading(false);
      }
    }

  }, [invalidateSession, clearSession]);

  // Handle expired sessions and cross-tab changes.
  useEffect(() => {

    const handleSessionExpired = () => {

      clearSession();

    };

    const handleStorageChange = (event) => {

      if (
        event.storageArea !== localStorage
      ) {
        return;
      }

      if (
        event.key !== TOKEN_KEY &&
        event.key !== null
      ) {
        return;
      }

      const currentToken = localStorage.getItem(TOKEN_KEY);

      // Ignore queued events superseded by a newer token.
      if (
        event.key === TOKEN_KEY &&
        event.newValue !== currentToken
      ) {
        return;
      }

      // Ignore obsolete clear events if a newer token exists.
      if (
        event.key === null &&
        currentToken !== null
      ) {
        return;
      }

      // Genuine external session changes still invalidate
      // outstanding authentication requests.
      restoreSession();

    };

    window.addEventListener(
      'lbs-session-expired',
      handleSessionExpired
    );

    window.addEventListener(
      'storage',
      handleStorageChange
    );

    restoreSession();

    return () => {

      authVersion.current += 1;

      advanceSession();

      window.removeEventListener(
        'lbs-session-expired',
        handleSessionExpired
      );

      window.removeEventListener(
        'storage',
        handleStorageChange
      );
    };

  }, [clearSession, restoreSession]);

  // Authenticate using email and password.
  const login = useCallback(async (
    email,
    password
  ) => {

    if (
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return false;
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      return false;
    }

    if (loginInProgress.current) {
      return false;
    }

    loginInProgress.current = true;

    const version = ++authVersion.current;

    // Invalidate outstanding API requests without
    // remounting the unauthenticated login form.
    advanceSession();

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    setUser(null);

    try {

      const data = await api.post(
        '/auth/login',
        {
          email: normalizedEmail,
          password
        }
      );

      if (
        version !== authVersion.current
      ) {
        return false;
      }

      saveSession(data);

      return true;

    } catch {

      if (
        version === authVersion.current
      ) {

        console.warn(
          'Authentication request failed.'
        );
      }

      return false;

    } finally {

      loginInProgress.current = false;

      if (
        version === authVersion.current
      ) {

        setLoading(false);
      }
    }

  }, [saveSession]);

  // End the local session immediately and revoke
  // the exact captured backend session independently.
  const logout = useCallback(() => {

    const token = localStorage.getItem(TOKEN_KEY);

    clearSession();

    if (!token) {
      return Promise.resolve(true);
    }

    return revokeSession(token).then((confirmed) => {

      if (!confirmed) {

        console.warn(
          "Signed out locally, but server-side session revocation could not be confirmed."
        );

        window.alert(
          "You have signed out on this device, but the server could not confirm session revocation. The previous session may remain valid until it expires."
        );
      }

      return confirmed;
    });

  }, [clearSession]);

  return (

    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        sessionId,
        login,
        logout
      }}
    >

      {children}

    </AuthContext.Provider>

  );

};

export const useAuth = () => {

  const context = useContext(AuthContext);

  if (!context) {

    throw new Error(
      'useAuth must be used within AuthProvider'
    );
  }

  return context;

};