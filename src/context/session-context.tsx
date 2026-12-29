import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Href } from 'expo-router';
import { loadJSON, saveJSON, removeKey, STORAGE_KEYS } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import { currentSignIn, loadAuth, onUserChange, currentUser, type AuthUser } from '@/services/api-client';
import { logout } from '@/services/auth-api';
import { registerThisDevice, unregisterThisDevice } from '@/services/notification-api';
import { startDeviceSync, stopDeviceSync } from '@/services/device-sync';
import { rememberRole } from '@/services/account-role';
import { markOnboarded } from '@/services/onboarding-sync';

/**
 * The four products. Each role gets its own navigation tree:
 *  - student     → /(tabs)
 *  - lecturer    → /lecturer
 *  - institution → /institution  (everyone who helps run a school: VC, dean, head of department…)
 *  - parent      → /parent
 */
export type UserRole = 'student' | 'lecturer' | 'institution' | 'parent';

export const ROLE_HOME: Record<UserRole, Href> = {
  student: '/(tabs)' as Href,
  lecturer: '/lecturer' as Href,
  institution: '/institution' as Href,
  parent: '/parent' as Href,
};

interface SessionContextType {
  role: UserRole | null;
  /** true once the saved session has been read from the device */
  hydrated: boolean;
  setRole: (role: UserRole) => void;
  /** Onboarding finished with this role: set it, and record it on the server (now, or when back online). */
  completeOnboarding: (role: UserRole) => void;
  /** The account signed in to the Zuri server, or null. */
  user: AuthUser | null;
  signOut: () => void;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

// The role is saved on the device so the app reopens in the right place.
// Server sign-in (tokens) lives in services/api-client and is mirrored here as `user`.
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole | null>(null);
  const [user, setUser] = useState<AuthUser | null>(currentUser());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => onUserChange(setUser), []);

  // Signed in: register this phone for Zuri's server notifications (no-op without permission).
  useEffect(() => {
    if (user) registerThisDevice();
    // Live sync with the student's other devices while signed in.
    if (user) startDeviceSync();
    else stopDeviceSync();
  }, [user?.id]);

  // "Delete all my data" empties this store.
  useEffect(() => onReset(() => setRoleState(null)), []);

  useEffect(() => {
    Promise.all([loadJSON<{ role: UserRole | null }>(STORAGE_KEYS.session), loadAuth()]).then(([saved, auth]) => {
      if (saved?.role) setRoleState(saved.role);
      setUser(auth?.user ?? null);
      setHydrated(true);
    });
  }, []);

  const setRole = (next: UserRole) => {
    setRoleState(next);
    saveJSON(STORAGE_KEYS.session, { role: next });
    // Remembered per account, so signing back in doesn't ask for the role again.
    rememberRole(currentUser()?.id, next).catch(() => {});
  };

  const completeOnboarding = (next: UserRole) => {
    setRole(next);
    markOnboarded(currentUser()?.id, next).catch(() => {});
  };

  const signOut = () => {
    // Also covers a role chosen before roles were remembered per account.
    if (role) rememberRole(currentUser()?.id ?? user?.id, role).catch(() => {});
    setRoleState(null);
    removeKey(STORAGE_KEYS.session);
    // Stop server pushes to this phone first (needs the token), then sign out.
    stopDeviceSync();
    const mine = currentSignIn();
    unregisterThisDevice().finally(() => logout(mine));
  };

  return (
    <SessionContext.Provider value={{ role, hydrated, setRole, completeOnboarding, user, signOut }}>{children}</SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
}
