import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, getDocs, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '@/src/services/firebase';
import { loadActiveWorkspace, signOutUser } from '@/src/services/auth';
import type { Business, BusinessSettings, Profile } from '@/src/types/database';

interface AuthContextValue {
  configured: boolean;
  authReady: boolean;
  loading: boolean;
  session: User | null;
  user: User | null;
  needsOnboarding: boolean;
  needsEmailVerification: boolean;
  profile: Profile | null;
  business: Business | null;
  settings: BusinessSettings | null;
  role: 'owner' | 'manager' | 'staff' | null;
  unreadNotifications: number;
  refreshWorkspace: () => Promise<{
    needsOnboarding: boolean;
    needsEmailVerification: boolean;
    hasBusiness: boolean;
  }>;
  refreshNotificationCount: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [role, setRole] = useState<'owner' | 'manager' | 'staff' | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshNotificationCount = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified || !business?.id) {
      setUnreadNotifications(0);
      return;
    }
    const path = `businesses/${business.id}/notifications`;
    try {
      const snap = await getDocs(
        query(
          collection(db, path),
          where('ownerId', '==', current.uid),
          where('isRead', '==', false),
          limit(100)
        )
      );
      setUnreadNotifications(snap.size);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }, [business?.id]);

  const refreshWorkspace = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setUser(null);
      setProfile(null);
      setBusiness(null);
      setSettings(null);
      setRole(null);
      setNeedsOnboarding(false);
      setNeedsEmailVerification(false);
      setUnreadNotifications(0);
      setLoading(false);
      return { needsOnboarding: false, needsEmailVerification: false, hasBusiness: false };
    }

    setLoading(true);
    try {
      const ws = await loadActiveWorkspace();
      setUser(currentUser);
      setProfile(ws.profile);
      setBusiness(ws.business);
      setSettings(ws.settings);
      setRole(ws.role);
      setNeedsOnboarding(ws.needsOnboarding);
      setNeedsEmailVerification(ws.needsEmailVerification);
      return {
        needsOnboarding: ws.needsOnboarding,
        needsEmailVerification: ws.needsEmailVerification,
        hasBusiness: Boolean(ws.business),
      };
    } catch (err) {
      console.error('Failed to load workspace:', err);
      return { needsOnboarding: false, needsEmailVerification: false, hasBusiness: false };
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void refreshWorkspace();
      } else {
        setProfile(null);
        setBusiness(null);
        setSettings(null);
        setRole(null);
        setNeedsOnboarding(false);
        setNeedsEmailVerification(false);
        setUnreadNotifications(0);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [refreshWorkspace]);

  // Real-time bounded unread notification listener gated by authReady, verified email & businessId
  useEffect(() => {
    if (!authReady || !user?.uid || !user.emailVerified || !business?.id) {
      setUnreadNotifications(0);
      return;
    }

    const notifPath = `businesses/${business.id}/notifications`;
    const q = query(
      collection(db, notifPath),
      where('ownerId', '==', user.uid),
      where('isRead', '==', false),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setUnreadNotifications(snap.size);
      },
      (error) => {
        console.error('Notification listener error:', error);
      }
    );

    return () => unsubscribe();
  }, [authReady, user?.uid, user?.emailVerified, business?.id]);

  const logout = useCallback(async () => {
    await signOutUser();
    setUser(null);
    setProfile(null);
    setBusiness(null);
    setSettings(null);
    setRole(null);
    setNeedsOnboarding(false);
    setNeedsEmailVerification(false);
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        configured: true,
        authReady,
        loading,
        session: user,
        user,
        needsOnboarding,
        needsEmailVerification,
        profile,
        business,
        settings,
        role,
        unreadNotifications,
        refreshWorkspace,
        refreshNotificationCount,
        logout,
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
