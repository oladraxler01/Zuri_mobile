import { apiRequest, currentUser, updateStoredUser, type AuthUser } from '@/services/api-client';
import { announceChange } from '@/services/device-sync';
import { askFlag } from '@/services/feature-flags';
import { listMemberships, type Membership } from '@/services/membership-api';
import { AreaSync, isNotFound, type AreaAdapter } from './engine';
import type { Store } from './common';

/**
 * The student's academic profile on the account, so a second phone, a
 * reinstall or the web shows the same name, university, department, level and
 * semester.
 *
 *   GET/PUT /users/me          first_name, last_name (full_name), school, department, academic_level, timezone
 *   GET/PUT /academic/profile  semester (and level as a number), when "onboarding_v1" is on; 404 = not deployed
 *   GET /users/me/memberships  identifier = matric number given when joining (read only)
 *
 * The server doesn't announce these writes, so after a save the phone posts
 * "profile.changed" for the student's other devices.
 *
 * Outbox key: `profile:details` (one entry; always sends the current profile).
 * While it waits, the catch-up leaves the phone's copy alone, so an edit made
 * offline is never replaced by the server's older one. So does the first sync
 * on a phone that already has a profile (it's uploaded instead). Otherwise
 * non-empty server values win. Faculty and the matric number have no server field to
 * write yet (BACKEND_REQUESTS #13) and stay on the phone.
 */

export const profileSync = new AreaSync('profile');
profileSync.listen();

export const PROFILE_KEY = 'profile:details';

export const SEMESTERS = ['First Semester', 'Second Semester'] as const;
export type Semester = (typeof SEMESTERS)[number];

export interface ProfileDetails {
  studentName: string;
  university: string;
  department: string;
  level: string;
  semester: Semester;
  matricNumber: string;
}

/** Fields whose change should be saved to the account. */
export const SYNCED_FIELDS: (keyof ProfileDetails)[] = ['studentName', 'university', 'department', 'level', 'semester'];

const clean = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** "300" or "300 level" (web) → "300L", the phone's format. Anything else as it is. */
export function normaliseLevel(v: unknown): string {
  const s = clean(v);
  const m = /^(\d{3})\s*(l|level)?$/i.exec(s);
  return m ? `${m[1]}L` : s;
}

export function normaliseSemester(v: unknown): Semester | '' {
  const s = clean(v).toLowerCase();
  if (s.startsWith('first') || s === '1') return 'First Semester';
  if (s.startsWith('second') || s === '2') return 'Second Semester';
  return '';
}

/** What the account holds, as phone fields. Empty values are left out (they never replace the phone's). */
export function fromServer(
  user: Partial<AuthUser> | undefined,
  academic?: { semester?: string | null } | null,
  memberships: Membership[] = []
): Partial<ProfileDetails> {
  const out: Partial<ProfileDetails> = {};
  const name = clean(user?.full_name) || [clean(user?.first_name), clean(user?.last_name)].filter(Boolean).join(' ');
  if (name) out.studentName = name;
  if (clean(user?.school)) out.university = clean(user?.school);
  if (clean(user?.department)) out.department = clean(user?.department);
  const level = normaliseLevel(user?.academic_level);
  if (level) out.level = level;
  const semester = normaliseSemester(academic?.semester);
  if (semester) out.semester = semester;
  const member = memberships.find((m) => m.is_default && clean(m.identifier)) ?? memberships.find((m) => clean(m.identifier));
  if (member) out.matricNumber = clean(member.identifier);
  return out;
}

/** The server's values that differ from the phone's, or null when nothing changes. */
export function profileChanges(local: ProfileDetails, server: Partial<ProfileDetails>): Partial<ProfileDetails> | null {
  const changes: Partial<ProfileDetails> = {};
  for (const [k, v] of Object.entries(server) as [keyof ProfileDetails, string][]) {
    // The matric number only fills an empty field: the phone's may be newer and has no server write yet.
    if (k === 'matricNumber' && local.matricNumber) continue;
    if (v && v !== local[k]) (changes as Record<string, string>)[k] = v;
  }
  return Object.keys(changes).length ? changes : null;
}

/** PUT /users/me body: non-empty fields only (the server keeps the rest). */
export function userBody(p: ProfileDetails): Record<string, string> {
  const [first, ...rest] = clean(p.studentName).split(/\s+/);
  const body: Record<string, string> = {
    first_name: first ?? '',
    last_name: rest.join(' '),
    school: clean(p.university),
    department: clean(p.department),
    academic_level: clean(p.level),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
  };
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== ''));
}

/** No answer yet is an error, not "off": the change is then sent later instead of being dropped. */
const academicOn = () => askFlag('onboarding_v1');

export function createProfileAdapter(store: Store<ProfileDetails>): AreaAdapter {
  const send = async () => {
    const p = store.get();
    const body = userBody(p);
    if (Object.keys(body).every((k) => k === 'timezone')) return; // nothing about them yet
    const res = await apiRequest<{ data?: AuthUser }>('/users/me', { method: 'PUT', body });
    const me = currentUser();
    if (res?.data && me && res.data.id === me.id) await updateStoredUser({ ...me, ...res.data });

    if (await academicOn()) {
      const lvl = parseInt(p.level, 10);
      try {
        await apiRequest('/academic/profile', {
          method: 'PUT',
          body: { ...(Number.isFinite(lvl) ? { level: lvl } : {}), semester: p.semester, timezone: body.timezone },
        });
      } catch (e) {
        if (!isNotFound(e)) throw e; // not deployed: the account copy above is enough
      }
    }
    announceChange('profile');
  };

  return {
    async catchUp(_cursor, ctx) {
      const { meta } = ctx;
      const res = await apiRequest<{ data?: AuthUser }>('/users/me');
      const user = res?.data;
      const me = currentUser();
      if (user && me && user.id === me.id) await updateStoredUser({ ...me, ...user });

      const [academic, memberships] = await Promise.all([
        academicOn().then((on) =>
          on ? apiRequest<{ semester?: string | null }>('/academic/profile').catch(() => null) : null
        ),
        listMemberships().catch(() => [] as Membership[]),
      ]);

      // First sync for this account on this phone, with a profile already set up
      // here (an install from before profile sync): the phone's copy is the one the
      // student last saw, and the upload that follows sends it. A fresh phone or a
      // reinstall has no name yet and takes the server's copy.
      const first = !meta.profileSeen;
      meta.profileSeen = true;
      const keepLocal = first && !!clean(store.get().studentName);

      // A local edit is waiting to upload: it's newer than the server's copy.
      if (!ctx.pending.has(PROFILE_KEY) && !keepLocal) {
        const changes = profileChanges(store.get(), fromServer(user, academic, memberships));
        if (changes) store.set((p) => ({ ...p, ...changes }));
      }
      return new Date().toISOString();
    },
    upload: send,
    push: send,
  };
}
