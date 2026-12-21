import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setApiAuthToken } from '../lib/api';
import type { AuthUser } from '../lib/types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  hasAdmin: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'signup';
  openAuthModal: (mode: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { name: string; email: string; password: string; phone?: string; zone?: string }) => Promise<void>;
  logout: () => Promise<void>;
  claimAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<{ hasAdmin: boolean }>('/api/auth/bootstrap-status');
      setHasAdmin(data.hasAdmin);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  const openAuthModal = useCallback((mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setApiAuthToken(data.token);
    setToken(data.token);
    setUser(data.user);
    setAuthModalOpen(false);
    await refreshBootstrap();
  }, [refreshBootstrap]);

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; phone?: string; zone?: string }) => {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setApiAuthToken(data.token);
      setToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
      await refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // stateless logout still clears memory
    }
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const claimAdmin = useCallback(async () => {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/claim-admin', {
      method: 'POST',
    });
    setApiAuthToken(data.token);
    setToken(data.token);
    setUser(data.user);
    setHasAdmin(true);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        hasAdmin,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        logout,
        claimAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
