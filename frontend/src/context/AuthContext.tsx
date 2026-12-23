import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as api from '../lib/api';
import type { PublicUser, Role } from '../types/auth';

type SessionMode = 'authenticated' | 'preview' | 'guest';

export const ENABLE_PREVIEW =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_PREVIEW === 'true';

interface AuthContextValue {
  user: PublicUser | null;
  activeRole: Role;
  mode: SessionMode;
  isBootstrapping: boolean;
  apiOnline: boolean | null;
  setActiveRole: (role: Role) => void;
  refreshApiHealth: () => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signInWithOtp: (email: string, code: string) => Promise<void>;
  activateInvite: (email: string, code: string, password: string) => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  enterPreviewMode: (role: Role) => void;
}

const DEMO_USERS: Record<Role, PublicUser> = {
  STUDENT: {
    id: 'preview-student',
    email: 'student@campusx.local',
    fullName: 'Abhang Kulkarni',
    institutionId: 'demo-inst',
    membershipId: 'preview-m-student',
    roles: ['STUDENT'],
    mustChangePassword: false,
  },
  TEACHER: {
    id: 'preview-teacher',
    email: 'teacher@campusx.local',
    fullName: 'Prof. Ananya Sharma',
    institutionId: 'demo-inst',
    membershipId: 'preview-m-teacher',
    roles: ['TEACHER'],
    mustChangePassword: false,
  },
  HOD: {
    id: 'preview-hod',
    email: 'hod@campusx.local',
    fullName: 'Dr. Vikram Deshmukh',
    institutionId: 'demo-inst',
    membershipId: 'preview-m-hod',
    roles: ['HOD', 'TEACHER'],
    mustChangePassword: false,
  },
  ADMIN: {
    id: 'preview-admin',
    email: 'admin@campusx.local',
    fullName: 'College Admin',
    institutionId: 'demo-inst',
    membershipId: 'preview-m-admin',
    roles: ['ADMIN'],
    mustChangePassword: false,
  },
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeRole, setActiveRole] = useState<Role>('STUDENT');
  const [mode, setMode] = useState<SessionMode>('guest');
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  const refreshApiHealth = useCallback(async () => {
    try {
      const h = await api.checkHealth();
      setApiOnline(h.status === 'ok');
    } catch {
      setApiOnline(false);
    }
  }, []);

  useEffect(() => {
    api.setOnSessionExpired(() => {
      setUser(null);
      setMode('guest');
    });
    return () => {
      api.setOnSessionExpired(null);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await refreshApiHealth();
      const refreshed = await api.refreshSession();
      if (!mounted) return;
      if (refreshed) {
        setUser(refreshed.user);
        setActiveRole(refreshed.user.roles[0] ?? 'STUDENT');
        setMode('authenticated');
      }
      setIsBootstrapping(false);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshApiHealth]);

  const applyAuthenticatedUser = useCallback((nextUser: PublicUser) => {
    setUser(nextUser);
    setActiveRole(nextUser.roles[0] ?? 'STUDENT');
    setMode('authenticated');
  }, []);

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      const res = await api.loginWithPassword(email, password);
      applyAuthenticatedUser(res.user);
    },
    [applyAuthenticatedUser],
  );

  const signInWithOtp = useCallback(
    async (email: string, code: string) => {
      const res = await api.loginWithOtp(email, code);
      applyAuthenticatedUser(res.user);
    },
    [applyAuthenticatedUser],
  );

  const activateInvite = useCallback(
    async (email: string, code: string, password: string) => {
      const res = await api.acceptInvite(email, code, password);
      applyAuthenticatedUser(res.user);
    },
    [applyAuthenticatedUser],
  );

  const updatePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const res = await api.changePassword(currentPassword, newPassword);
      setUser(res.user);
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (mode === 'authenticated') {
      await api.logout();
    } else {
      api.setAccessToken(null);
    }
    setUser(null);
    setMode('guest');
  }, [mode]);

  const enterPreviewMode = useCallback((role: Role) => {
    if (!ENABLE_PREVIEW) return;
    api.setAccessToken(null);
    setUser(DEMO_USERS[role]);
    setActiveRole(role);
    setMode('preview');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        activeRole,
        mode,
        isBootstrapping,
        apiOnline,
        setActiveRole,
        refreshApiHealth,
        signInWithPassword,
        signInWithOtp,
        activateInvite,
        updatePassword,
        signOut,
        enterPreviewMode,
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
