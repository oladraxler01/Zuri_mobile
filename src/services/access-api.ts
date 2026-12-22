import { useSyncExternalStore } from 'react';
import { ApiError, apiRequest, currentUser, onUserChange } from '@/services/api-client';

/**
 * What this account can open, and what each school role may do (backend
 * migration 072, docs/api/SCHOOL_ROLES.md):
 *
 *   GET /academic/me/access → { accounts, children }
 *
 * The apps use it to pick the right app and to hide what a role can't do. The
 * server checks every call again, so nothing here is a security boundary.
 * A server from before this answers 404: `null` then means "it doesn't say",
 * and the older membership rules decide.
 */

export type SchoolPermission =
  | 'overview.view' | 'students.view' | 'students.contact' | 'staff.view' | 'staff.approve' | 'courses.view' | 'courses.manage'
  | 'classes.view' | 'report.view' | 'reviews.view' | 'reviews.raise' | 'reviews.answer' | 'notices.view' | 'notices.send'
  | 'audit.view' | 'people.appoint' | 'moderation' | 'school.manage'
  | 'results.view' | 'results.manage' | 'fees.view' | 'fees.manage';

export interface AccessAccount {
  type: 'student' | 'lecturer' | 'school';
  institution_id: string;
  institution_name: string | null;
  institution_kind: string;
  role: string;
  status: string;
  /** "Head of department", or the school's own title. School roles only. */
  label: string | null;
  title: string | null;
  unit: { type: 'faculty' | 'department'; id: string; name: string } | null;
  /** A dean or head of department whose faculty or department isn't set yet: they see nothing until it is. */
  needs_unit?: boolean;
  permissions: string[];
}

export interface Access {
  accounts: AccessAccount[];
  /** Students this person is linked to as a parent. */
  children: number;
}

/** null: a server from before roles. Throws when offline. */
export async function fetchAccess(): Promise<Access | null> {
  try {
    const res = await apiRequest<Access>('/academic/me/access');
    return res && Array.isArray(res.accounts) ? { accounts: res.accounts, children: res.children ?? 0 } : null;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** The school roles held at one school. */
export function schoolAccounts(access: Access | null, institutionId?: string | null): AccessAccount[] {
  return (access?.accounts ?? []).filter((a) => a.type === 'school' && (!institutionId || a.institution_id === institutionId));
}

/** Everything the person's roles at this school allow together. */
export function permissionsAt(access: Access | null, institutionId: string | null): Set<string> {
  return new Set(schoolAccounts(access, institutionId).flatMap((a) => a.permissions));
}

/** A student, or a teacher, at a secondary school: they have report cards and classes to mark. */
export const atSecondary = (access: Access | null, type: 'student' | 'lecturer') => !!access?.accounts.some((a) => a.type === type && a.institution_kind === 'secondary');

/** "Head of department · Computing" */
export function roleLine(a: AccessAccount): string {
  return [a.label, a.unit?.name].filter(Boolean).join(' · ');
}

// ─── The last answer, shared by the screens ──────────────────────

let state: { userId?: string; access: Access | null } = { access: null };
const listeners = new Set<() => void>();
const set = (next: typeof state) => {
  state = next;
  listeners.forEach((l) => l());
};
onUserChange((u) => {
  if (u?.id !== state.userId) set({ userId: u?.id, access: null });
});

/** Ask again, and tell every screen that shows it. */
export async function refreshAccess(): Promise<Access | null> {
  const userId = currentUser()?.id;
  if (!userId) return null;
  const access = await fetchAccess();
  if (currentUser()?.id === userId) set({ userId, access });
  return access;
}

export function useAccess(): Access | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state.access,
    () => state.access
  );
}
