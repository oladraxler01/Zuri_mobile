import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, apiRequest, currentUser, updateStoredUser, type AuthUser } from '@/services/api-client';
import { ONBOARDING_ROLES as ROLES, isLockedRole, lookUpStudentFirstRole, rememberedRole, roleForOnboardedUser, roleFromAccess } from '@/services/account-role';
import { FEATURES } from '@/constants/features';
import { refreshAccess } from '@/services/access-api';
import { listMemberships, type Membership } from '@/services/membership-api';
import type { UserRole } from '@/context/session-context';

/**
 * "Onboarding finished" and the app it chose live on the server, so the
 * account opens straight into the app on any phone and on the web.
 *
 *   user.onboarded_at      ISO time onboarding first finished, or null
 *   user.onboarding_role   "student" | "lecturer" | "institution" | "parent" | null
 *   PUT /users/me/onboarding { role } → { data: user }
 *       Sets onboarding_role, and onboarded_at the first time. Never changes
 *       the RBAC role or memberships.
 *
 * An older server sends neither field (undefined) and answers the PUT with
 * 404: the phone then behaves exactly as before and tries the PUT again on
 * the next start or reconnect. A PUT that fails for any reason is kept as a
 * pending flag per account and retried the same way.
 */

export const pendingKey = (userId: string) => `zuri.onboarding.pending.${userId}`;

/** The server sends the onboarding fields (a server from before this change doesn't). */
export function serverKnowsOnboarding(user: AuthUser | null | undefined): boolean {
  return !!user && user.onboarded_at !== undefined;
}

/** Look up memberships and pick the role (see roleForOnboardedUser). Never throws. */
export async function serverOnboardedRole(user: AuthUser): Promise<UserRole | null> {
  if (!user.onboarded_at) return null;
  const [memberships, access] = await Promise.all([
    listMemberships().catch(() => [] as Membership[]),
    refreshAccess().catch(() => null),
  ]);
  return roleFromAccess(access, null) ?? roleForOnboardedUser(user, memberships);
}

export async function pendingRole(userId: string): Promise<UserRole | null> {
  const v = await AsyncStorage.getItem(pendingKey(userId)).catch(() => null);
  return ROLES.includes(v as UserRole) ? (v as UserRole) : null;
}

let flushing: Promise<void> | null = null;

/** Send a pending PUT for the signed-in account, if there is one. Never throws. */
export function flushOnboarding(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    const user = currentUser();
    if (!user) return;
    const role = await pendingRole(user.id);
    // A locked role is never written to the server; the save waits until its app opens.
    if (!role || isLockedRole(role)) return;
    try {
      const res = await apiRequest<{ data?: AuthUser }>('/users/me/onboarding', { method: 'PUT', body: { role } });
      // Signed out or switched account meanwhile: the flag stays for that account.
      if (currentUser()?.id !== user.id) return;
      await AsyncStorage.removeItem(pendingKey(user.id)).catch(() => {});
      const updated = res?.data;
      await updateStoredUser(
        updated && typeof updated === 'object' && updated.id === user.id
          ? updated
          : { ...user, onboarded_at: user.onboarded_at ?? new Date().toISOString(), onboarding_role: role }
      );
    } catch (e) {
      // 404: a server from before this change. Offline or anything else: try again later.
      if (!(e instanceof ApiError && e.status === 404)) console.warn('[onboarding] could not save on the server; will retry', e);
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Onboarding finished on this phone with `role`: save it on the server (now, or later). */
export async function markOnboarded(userId: string | undefined, role: UserRole): Promise<void> {
  if (!userId) return;
  await AsyncStorage.setItem(pendingKey(userId), role).catch(() => {});
  await flushOnboarding();
}

/**
 * Self-heal: the phone has a role but the server says onboarding never
 * finished (accounts set up before this change). Send the PUT once.
 */
export async function healOnboarding(user: AuthUser | null, localRole: UserRole | null): Promise<void> {
  if (!user || !localRole || isLockedRole(localRole)) return;
  if (user.onboarded_at !== null) return; // finished on the server, or an older server (undefined)
  if (await pendingRole(user.id)) return flushOnboarding();
  await markOnboarded(user.id, localRole);
}

/**
 * App start with a signed-in account. Refreshes the user from the server,
 * then:
 * - no role on this phone, but onboarding finished on the server → returns
 *   the role to open (the caller saves it and skips onboarding);
 * - a role on this phone, but the server says not finished → heals;
 * - sends any pending PUT.
 * Returns null to keep today's behaviour. Never throws.
 */
export async function onboardingAtStart(localRole: UserRole | null): Promise<UserRole | null> {
  let user = currentUser();
  if (!user) return null;
  try {
    const res = await apiRequest<{ data?: AuthUser }>('/users/me');
    if (res?.data?.id === user.id) {
      await updateStoredUser(res.data);
      user = currentUser() ?? user;
    }
  } catch {
    // offline: decide from the saved copy
  }
  if (!localRole) {
    const role = FEATURES.studentOnlyLaunch ? await studentOnlyAtStart(user) : await serverOnboardedRole(user);
    flushOnboarding();
    return role;
  }
  await healOnboarding(user, localRole);
  await flushOnboarding();
  return null;
}

/** Students only: a lecturer, school or parent account is locked even before it finished onboarding. */
async function studentOnlyAtStart(user: AuthUser): Promise<UserRole | null> {
  const role = await lookUpStudentFirstRole(user, await rememberedRole(user.id).catch(() => null));
  return role === 'student' && !user.onboarded_at ? null : role;
}
