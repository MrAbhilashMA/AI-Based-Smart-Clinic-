import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, AuthUser, setApiToken, setUnauthorizedHandler } from '../services/apiClient';
import type { LanguageCode, ToastMessage } from '../types/clinic';

export type PortalMode = 'all' | 'patient' | 'reception' | 'doctor';

export const PORTAL_MODE: PortalMode = (() => {
  const raw = (import.meta.env.VITE_PORTAL_MODE as string | undefined)?.toLowerCase();
  if (raw === 'patient' || raw === 'reception' || raw === 'doctor') return raw;
  return 'all';
})();

interface AuthContextValue {
  pathname: string;
  navigate: (path: string, replace?: boolean) => void;
  user: AuthUser | null;
  authError: string | null;
  login: (
    portal: 'patient' | 'reception' | 'doctor',
    loginId: string,
    password: string
  ) => Promise<void>;
  registerPatient: (body: {
    fullName: string;
    loginId: string;
    phone: string;
    password: string;
    preferredLanguage: LanguageCode;
    dateOfBirth?: string;
    gender?: string;
    address?: string;
  }) => Promise<AuthUser>;
  setupDemoAccount: (
    portal: 'patient' | 'reception' | 'doctor',
    loginId: string,
    password: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeToastId() {
  return `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [pathname, setPathname] = useState<string>(() => {
    if (typeof window === 'undefined') return '/patient';
    return window.location.pathname || '/';
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const onPop = () => {
      setPathname(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    if (typeof window !== 'undefined') {
      if (replace) {
        window.history.replaceState({}, '', path);
      } else {
        window.history.pushState({}, '', path);
      }
      setPathname(path);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = makeToastId();
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      setUser(null);
      setAuthError(message || 'Session expired. Please sign in again.');
      pushToast({
        type: 'warning',
        title: 'Session expired',
        message: 'Please sign in again to continue.',
      });
    });
    return () => setUnauthorizedHandler(null);
  }, [pushToast]);

  const login = useCallback(
    async (portal: 'patient' | 'reception' | 'doctor', loginId: string, password: string) => {
      setAuthError(null);
      const res = await apiClient.login({ portal, loginId, password });
      setApiToken(res.token);
      setUser(res.user);
      pushToast({
        type: 'success',
        title: `Signed in as ${res.user.displayName}`,
      });
    },
    [pushToast]
  );

  const registerPatient = useCallback(
    async (body: {
      fullName: string;
      loginId: string;
      phone: string;
      password: string;
      preferredLanguage: LanguageCode;
      dateOfBirth?: string;
      gender?: string;
      address?: string;
    }): Promise<AuthUser> => {
      setAuthError(null);
      const res = await apiClient.registerPatient(body);
      setApiToken(res.token);
      setUser(res.user);
      pushToast({
        type: 'success',
        title: 'Account created',
        message: 'You are now signed in to the Patient Portal.',
      });
      return res.user;
    },
    [pushToast]
  );

  const setupDemoAccount = useCallback(
    async (portal: 'patient' | 'reception' | 'doctor', loginId: string, password: string) => {
      setAuthError(null);
      const res = await apiClient.setupDemoAccount({ portal, loginId, password });
      setApiToken(res.token);
      setUser(res.user);
      pushToast({
        type: 'success',
        title: 'Password configured',
        message: `Signed in as ${res.user.displayName}.`,
      });
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.logout();
    } catch {
      // Ignore logout network failure
    }
    setApiToken(null);
    setUser(null);
    pushToast({ type: 'info', title: 'Signed out' });
  }, [pushToast]);

  return (
    <AuthContext.Provider
      value={{
        pathname,
        navigate,
        user,
        authError,
        login,
        registerPatient,
        setupDemoAccount,
        logout,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
