import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, getToken, isDemoMode, setDemoMode, setToken } from '../api/client';
import { demoStore } from '../api/demoStore';
import { Role, SettingsResponse, UserResponse } from '../types/api';
import { clearScopeCache, getScopeFromJwt } from '../utils/offlineDb';

const STASHED_TOKEN_KEY = 'inventory-stashed-real-token';

interface AuthContextValue {
  user: UserResponse | null;
  settings: SettingsResponse | null;
  loading: boolean;
  demo: boolean;
  canReturnToAccount: boolean;
  sessionKey: string;
  unseenAlerts: number;
  trashedCount: number;
  isOwner: boolean;
  isManagerUp: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    businessName: string;
    currency: string;
    timezone: string;
    ownerName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  enterDemo: (role?: Role) => Promise<void>;
  exitDemo: () => Promise<void>;
  switchDemoRole: (role: Role) => void;
  logout: () => void;
  refreshMeta: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserResponse | null>(null);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [unseenAlerts, setUnseenAlerts] = useState(0);
  const [trashedCount, setTrashedCount] = useState(0);
  const [demo, setDemo] = useState<boolean>(isDemoMode());
  const [canReturnToAccount, setCanReturnToAccount] = useState<boolean>(() =>
    Boolean(sessionStorage.getItem(STASHED_TOKEN_KEY))
  );
  const [loading, setLoading] = useState(true);
  const userRoleRef = useRef<Role | undefined>(undefined);
  userRoleRef.current = user?.role;

  const refreshMeta = useCallback(async (roleOverride?: Role) => {
    try {
      const effectiveRole = roleOverride ?? userRoleRef.current;
      const canSeeTrash = effectiveRole === 'OWNER' || effectiveRole === 'MANAGER';
      const [s, d, t] = await Promise.all([
        api.getSettings(),
        api.getDashboard(),
        canSeeTrash ? api.listTrashedProducts().catch(() => []) : Promise.resolve([]),
      ]);
      setSettings(s);
      setUnseenAlerts(d.unseenNotifications);
      setTrashedCount(t.length);
    } catch {
      // ignore transient meta failures
    }
  }, []);

  const logout = useCallback(() => {
    const scopeInfo = getScopeFromJwt(getToken());
    if (scopeInfo) {
      void clearScopeCache(scopeInfo.scope);
    }
    sessionStorage.removeItem(STASHED_TOKEN_KEY);
    setCanReturnToAccount(false);
    setToken(null);
    setDemoMode(false);
    setDemo(false);
    setUser(null);
    setSettings(null);
    setUnseenAlerts(0);
    setTrashedCount(0);
  }, []);

  // Immediately clear UI state if backend rejects token with 401 (e.g. expired or deactivated)
  useEffect(() => {
    const onUnauth = () => logout();
    window.addEventListener('inventory:unauthorized', onUnauth);
    return () => window.removeEventListener('inventory:unauthorized', onUnauth);
  }, [logout]);

  useEffect(() => {
    let active = true;
    async function restore() {
      if (isDemoMode()) {
        setDemo(true);
        const u = demoStore.getCurrentUser();
        if (active) {
          setUser(u);
          await refreshMeta(u.role);
          setLoading(false);
        }
        return;
      }
      if (!getToken()) {
        if (active) setLoading(false);
        return;
      }
      try {
        const me = await api.me();
        if (active) {
          setUser(me);
          await refreshMeta(me.role);
        }
      } catch {
        setToken(null);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    restore();
    return () => {
      active = false;
    };
  }, [refreshMeta]);

  const login = async (email: string, password: string) => {
    sessionStorage.removeItem(STASHED_TOKEN_KEY);
    setCanReturnToAccount(false);
    setDemoMode(false);
    setDemo(false);
    setSettings(null);
    const res = await api.login(email, password);
    setToken(res.accessToken);
    setUser(res.user);
    await refreshMeta(res.user.role);
  };

  const register = async (payload: {
    businessName: string;
    currency: string;
    timezone: string;
    ownerName: string;
    email: string;
    password: string;
  }) => {
    sessionStorage.removeItem(STASHED_TOKEN_KEY);
    setCanReturnToAccount(false);
    setDemoMode(false);
    setDemo(false);
    setSettings(null);
    const res = await api.register(payload);
    setToken(res.accessToken);
    setUser(res.user);
    await refreshMeta(res.user.role);
  };

  const enterDemo = async (role: Role = 'OWNER') => {
    const liveToken = getToken();
    if (liveToken && !isDemoMode()) {
      sessionStorage.setItem(STASHED_TOKEN_KEY, liveToken);
      setCanReturnToAccount(true);
    }
    setToken(null);
    setDemoMode(true);
    setDemo(true);
    demoStore.reset();
    const u = demoStore.switchRole(role);
    setUser(u);
    await refreshMeta(u.role);
  };

  const exitDemo = async () => {
    const saved = sessionStorage.getItem(STASHED_TOKEN_KEY);
    if (saved) {
      sessionStorage.removeItem(STASHED_TOKEN_KEY);
      setCanReturnToAccount(false);
      setDemoMode(false);
      setDemo(false);
      setToken(saved);
      try {
        const me = await api.me();
        setUser(me);
        await refreshMeta(me.role);
        return;
      } catch {
        // Stashed token expired; fall through to clean logout
      }
    }
    logout();
  };

  const switchDemoRole = (role: Role) => {
    if (!demo) return;
    const u = demoStore.switchRole(role);
    setUser({ ...u });
  };

  const isOwner = user?.role === 'OWNER';
  const isManagerUp = user?.role === 'OWNER' || user?.role === 'MANAGER';
  // Unique per-user/mode key forces React to unmount & wipe all page state on account switch
  const sessionKey = user ? `${demo ? 'demo' : 'live'}:${user.id}:${settings?.id ?? 0}` : 'anon';

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        demo,
        canReturnToAccount,
        sessionKey,
        unseenAlerts,
        trashedCount,
        isOwner,
        isManagerUp,
        login,
        register,
        enterDemo,
        exitDemo,
        switchDemoRole,
        logout,
        refreshMeta,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
