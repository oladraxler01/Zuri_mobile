import type { Href } from 'expo-router';
import { FEATURES } from '@/constants/features';
import type { AuthUser } from '@/services/api-client';
import { listMemberships, type Membership } from '@/services/membership-api';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import type { UserRole } from '@/context/session-context';
import { refreshAccess, type Access } from '@/services/access-api';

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
  'bursar',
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

/** The apps the server says this account can open, the one with the most to do first. */
export function openableRoles(access: Access | null): UserRole[] {
  const has = (type: string) => !!access?.accounts.some((a) => a.type === type);
  return [
    ...(has('school') ? (['institution'] as const) : []),
    ...(has('lecturer') ? (['lecturer'] as const) : []),
    ...(has('student') ? (['student'] as const) : []),
    ...(access?.children ? (['parent'] as const) : []),
  ];
}

/**
 * The app to open when the server lists the accounts: the one last used here if
 * it's still theirs, so a head of department who teaches lands where they left
 * off. Null when the list decides nothing and the older rules below should.
 */
export function roleFromAccess(access: Access | null, remembered: UserRole | null): UserRole | null {
  const open = openableRoles(access);
  if (remembered && open.includes(remembered)) return remembered;
  if (open[0] === 'institution') return 'institution';
  return open.length === 1 && open[0] === 'parent' && !remembered ? 'parent' : null;
}

export const ONBOARDING_ROLES: UserRole[] = ['student', 'lecturer', 'institution', 'parent'];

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

// ─── Students only, for now (FEATURES.studentOnlyLaunch) ──────────

/** True for a lecturer, school or parent role while only students can use Zuri. */
export function isLockedRole(role: UserRole | null | undefined): boolean {
  return FEATURES.studentOnlyLaunch && !!role && role !== 'student';
}

/**
 * The role for an account while only students can use Zuri. Student whenever
 * anything says they are one, even if they also teach, run a school or have a child
 * here. Otherwise the role they do have, which is locked. Null: a new account.
 * `user.role` alone never makes someone a student: every new account has it.
 */
export function studentFirstRole(
  user: AuthUser,
  memberships: Pick<Membership, 'role' | 'status'>[],
  access: Access | null,
  remembered: UserRole | null
): UserRole | null {
  const open = openableRoles(access);
  const student =
    open.includes('student') ||
    memberships.some((m) => norm(m.role) === 'student' && norm(m.status) === 'active') ||
    user.onboarding_role === 'student' ||
    remembered === 'student';
  if (student) return 'student';
  const chosen = ONBOARDING_ROLES.includes(user.onboarding_role as UserRole) ? (user.onboarding_role as UserRole) : null;
  return open[0] ?? roleFromServer(user.role, memberships) ?? chosen ?? chooseRole(null, remembered);
}

/** studentFirstRole, asking the server. `sure` is false when the server couldn't be asked. Never throws. */
async function askStudentFirstRole(user: AuthUser, remembered: UserRole | null): Promise<{ role: UserRole | null; sure: boolean }> {
  let sure = true;
  const failed = <T,>(instead: T) => () => {
    sure = false;
    return instead;
  };
  const [memberships, access] = await Promise.all([
    listMemberships().catch(failed([] as Membership[])),
    refreshAccess().catch(failed(null)),
  ]);
  return { role: studentFirstRole(user, memberships, access, remembered), sure };
}

export async function lookUpStudentFirstRole(user: AuthUser, remembered: UserRole | null): Promise<UserRole | null> {
  return (await askStudentFirstRole(user, remembered)).role;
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
  parent: '/parent' as Href,
};

export interface SignInDestination {
  /** Set this as the session role before going; null while onboarding is still needed. */
  role: UserRole | null;
  href: Href;
  /** A student who has never been in: mark them set up, and show them round. */
  isNew?: boolean;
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
  if (FEATURES.studentOnlyLaunch) return studentOnlyDestination(user, opts);
  const [memberships, access] = await Promise.all([
    listMemberships().catch(() => [] as Membership[]),
    refreshAccess().catch(() => null),
  ]);
  const server = roleFromServer(user.role, memberships);
  // The role saved for this account, else the one still set on the phone (an expired session).
  const remembered = opts.freshStart
    ? null
    : ((await rememberedRole(user.id).catch(() => null)) ?? opts.currentRole ?? null);
  const listed = roleFromAccess(access, remembered);
  const role = listed ?? chooseRole(server, remembered);
  // Neither keeps a profile on the phone, so there is nothing to set up again.
  if (listed === 'institution' || role === 'parent') return { role, href: ROLE_PATH[role!] };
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

/**
 * After sign-in while only students can use Zuri: the student app, or the locked page. A new
 * account goes straight in; nothing about their school is asked until something needs it.
 */
async function studentOnlyDestination(user: AuthUser, opts: { freshStart: boolean; currentRole?: UserRole | null }): Promise<SignInDestination> {
  const remembered = opts.freshStart ? null : ((await rememberedRole(user.id).catch(() => null)) ?? opts.currentRole ?? null);
  const { role, sure } = await askStudentFirstRole(user, remembered);
  // The root layout shows the locked page for these, whatever the address.
  if (isLockedRole(role)) return { role, href: '/' as Href };
  if (role && (remembered || user.onboarded_at)) return { role, href: ROLE_PATH.student };
  // Nobody is made a student on a guess: they may teach, and that would be saved on their account.
  if (!role && !sure) return { role: null, href: '/onboarding/opening' as Href };
  return { role: 'student', href: ROLE_PATH.student, isNew: true };
}
