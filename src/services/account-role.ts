import type { Href } from 'expo-router';
import type { AuthUser } from '@/services/api-client';
import { listMemberships, type Membership } from '@/services/membership-api';
import { loadJSON, saveJSON, removeKey } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import type { UserRole } from '@/context/session-context';

/**
 * Which app an account opens after signing in (student, lecturer or School Board).
 *
 * The server decides first: a school admin role opens School Board, a lecturer
 * membership (pending or confirmed) opens the lecturer app. Otherwise the role
 * this phone last used for that account is reused, so signing out and back in
 * doesn't ask for the university and role again. School Board is never opened
 * on the phone's word alone.
 */

/** Server roles that may use School Board (HOD = department_admin, Administrator = institution_admin). */
export const SCHOOL_ADMIN_ROLES = new Set([
  'institution_admin',
  'department_admin',
  'faculty_admin',
  'registry_officer',
  'super_admin',
  'admin',
]);
const LECTURER_ROLES = new Set(['lecturer', 'instructor']);
const ENDED = new Set(['suspended', 'revoked', 'rejected', 'removed']);

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();

export function isSchoolAdminRole(role?: string | null): boolean {
  return SCHOOL_ADMIN_ROLES.has(norm(role));
}

/** The app the server's records point to, or null when they don't say. */
export function roleFromServer(
  userRole: string | null | undefined,
  memberships: Pick<Membership, 'role' | 'status'>[]
): UserRole | null {
  const live = memberships.filter((m) => !ENDED.has(norm(m.status)));
  const active = (m: Pick<Membership, 'status'>) => norm(m.status) === 'active';
  if (isSchoolAdminRole(userRole) || live.some((m) => active(m) && isSchoolAdminRole(m.role))) return 'institution';
  if (LECTURER_ROLES.has(norm(userRole)) || live.some((m) => LECTURER_ROLES.has(norm(m.role)))) return 'lecturer';
  if (live.some((m) => active(m) && norm(m.role) === 'student')) return 'student';
  return null;
}

/** Server first for lecturer and School Board; then what this phone remembers (never School Board). */
export function chooseRole(server: UserRole | null, remembered: UserRole | null): UserRole | null {
  if (server === 'institution' || server === 'lecturer') return server;
  const fromPhone = remembered === 'institution' ? null : remembered;
  return fromPhone ?? server;
}

// ─── Remembered role per account (this phone only) ────────────────

const KEY = 'lexi.roleByAccount.v1';
type Remembered = Record<string, UserRole>;

export async function rememberRole(userId: string | undefined, role: UserRole): Promise<void> {
  if (!userId) return;
  const all = (await loadJSON<Remembered>(KEY)) ?? {};
  if (all[userId] === role) return;
  await saveJSON(KEY, { ...all, [userId]: role });
}

export async function rememberedRole(userId: string): Promise<UserRole | null> {
  const all = await loadJSON<Remembered>(KEY);
  return all?.[userId] ?? null;
}

// "Delete all my data" forgets these too.
onReset(() => {
  removeKey(KEY);
});

// ─── After sign-in ────────────────────────────────────────────────

export interface SignInDestination {
  /** Set this as the session role before going; null while onboarding is still needed. */
  role: UserRole | null;
  href: Href;
}

/**
 * Where to go after a successful sign-in.
 * @param freshStart this phone held another account's data, which was cleared
 * @param lecturerSetUp the lecturer profile on this phone is complete
 */
export async function destinationAfterSignIn(
  user: AuthUser,
  opts: { freshStart: boolean; lecturerSetUp: boolean; currentRole?: UserRole | null }
): Promise<SignInDestination> {
  const memberships = await listMemberships().catch(() => [] as Membership[]);
  const server = roleFromServer(user.role, memberships);
  // The role saved for this account, else the one still set on the phone (an expired session).
  const remembered = opts.freshStart
    ? null
    : ((await rememberedRole(user.id).catch(() => null)) ?? opts.currentRole ?? null);
  const role = chooseRole(server, remembered);

  if (role === 'institution') return { role, href: '/institution' as Href };
  // A new phone has none of the profile that lives on the phone: set it up again.
  if (!role || opts.freshStart) {
    if (role === 'lecturer') return { role: null, href: '/onboarding/lecturer-setup' as Href };
    return { role: null, href: '/onboarding/institution' as Href };
  }
  if (role === 'lecturer' && !opts.lecturerSetUp) return { role: null, href: '/onboarding/lecturer-setup' as Href };
  return { role, href: (role === 'lecturer' ? '/lecturer' : '/(tabs)') as Href };
}
