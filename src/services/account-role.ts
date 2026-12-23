import type { Href } from 'expo-router';
import type { AuthUser } from '@/services/api-client';
import { listMemberships, type Membership } from '@/services/membership-api';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';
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

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();

export function isSchoolAdminRole(role?: string | null): boolean {
  return SCHOOL_ADMIN_ROLES.has(norm(role));
}

export function isLecturerRole(role?: string | null): boolean {
  return LECTURER_ROLES.has(norm(role));
}

/** The app the server's records point to, or null when they don't say. */
export function roleFromServer(
  userRole: string | null | undefined,
  memberships: Pick<Membership, 'role' | 'status'>[]
): UserRole | null {
  // Membership status is active, pending (waiting for a school admin) or suspended.
  const active = memberships.filter((m) => norm(m.status) === 'active');
  const pending = memberships.filter((m) => norm(m.status) === 'pending');
  if (isSchoolAdminRole(userRole) || active.some((m) => isSchoolAdminRole(m.role))) return 'institution';
  if (isLecturerRole(userRole) || [...active, ...pending].some((m) => isLecturerRole(m.role))) return 'lecturer';
  if (active.some((m) => norm(m.role) === 'student')) return 'student';
  return null;
}

type Place = Pick<Membership, 'role' | 'status' | 'institution_id' | 'is_default'>;

/** The school this account runs: its first active admin membership, or null. */
export function managedSchool<M extends Place>(memberships: M[]): M | null {
  return memberships.find((m) => isSchoolAdminRole(m.role) && norm(m.status ?? 'active') === 'active' && !!m.institution_id) ?? null;
}

/** The membership someone teaches under: an active one before one still waiting for approval. */
export function teachingMembership<M extends Place>(memberships: M[]): M | null {
  const mine = memberships.filter((m) => isLecturerRole(m.role));
  return mine.find((m) => norm(m.status) === 'active') ?? mine.find((m) => norm(m.status) === 'pending') ?? null;
}

/**
 * The membership behind the app that's open, so someone who teaches at one
 * school and studies at another sees each one's words in the right place.
 */
export function membershipForRole<M extends Place>(memberships: M[], role: UserRole | null): M | null {
  if (role === 'student') {
    const studies = memberships.filter((m) => norm(m.role) === 'student' && norm(m.status) === 'active');
    return studies.find((m) => m.is_default) ?? studies[0] ?? null;
  }
  const runs = managedSchool(memberships);
  const teaches = teachingMembership(memberships);
  return (role === 'lecturer' ? (teaches ?? runs) : (runs ?? teaches)) ?? memberships[0] ?? null;
}

/** Server first for lecturer and School Board; then what this phone remembers (never School Board). */
export function chooseRole(server: UserRole | null, remembered: UserRole | null): UserRole | null {
  if (server === 'institution' || server === 'lecturer') return server;
  const fromPhone = remembered === 'institution' ? null : remembered;
  return fromPhone ?? server;
}

export const ONBOARDING_ROLES: UserRole[] = ['student', 'lecturer', 'institution'];

/**
 * The app for an account the server says finished onboarding, chosen the way
 * the web does: the server's role or memberships first (lecturer, or a school
 * admin → School Board), then the role onboarding chose. School Board is never
 * chosen from onboarding_role alone. Null when onboarding isn't finished (or
 * the server doesn't say), or no safe role is known.
 */
export function roleForOnboardedUser(
  user: AuthUser,
  memberships: Pick<Membership, 'role' | 'status'>[]
): UserRole | null {
  if (!user.onboarded_at) return null;
  const server = roleFromServer(user.role, memberships);
  if (server === 'institution' || server === 'lecturer') return server;
  const chosen = ONBOARDING_ROLES.includes(user.onboarding_role as UserRole) ? (user.onboarding_role as UserRole) : null;
  if (chosen && chosen !== 'institution') return chosen;
  return server; // 'student' from an active membership, or null
}

// ─── Remembered role per account (this phone only) ────────────────

// Under the "lexi." prefix, so "Delete all my data" clears it with everything else.
const KEY = STORAGE_KEYS.roleByAccount;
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

// ─── After sign-in ────────────────────────────────────────────────

const ROLE_PATH: Record<UserRole, Href> = {
  student: '/(tabs)' as Href,
  lecturer: '/lecturer' as Href,
  institution: '/institution' as Href,
};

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
  // No role on this phone, but onboarding finished on the server (another phone, the web):
  // open the app straight away, with the role picked the way the web picks it.
  if (!remembered && user.onboarded_at) {
    const onboarded = roleForOnboardedUser(user, memberships);
    if (onboarded) return { role: onboarded, href: ROLE_PATH[onboarded] };
  }

  if (role === 'institution') return { role, href: '/institution' as Href };
  // A new phone has none of the profile that lives on the phone: set it up again.
  if (!role || opts.freshStart) {
    if (role === 'lecturer') return { role: null, href: '/onboarding/lecturer-setup' as Href };
    return { role: null, href: '/onboarding/institution' as Href };
  }
  if (role === 'lecturer' && !opts.lecturerSetUp) return { role: null, href: '/onboarding/lecturer-setup' as Href };
  return { role, href: (role === 'lecturer' ? '/lecturer' : '/(tabs)') as Href };
}
