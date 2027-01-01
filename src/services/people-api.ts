import { apiRequest } from '@/services/api-client';
import { schoolWords } from '@/utils/school-words';
import { loadJSON, removeKey, saveJSON } from '@/utils/storage';

/**
 * People and contacts (backend course groups part 1, migration 055).
 *
 *   GET/PUT /academic/people/me             { username }
 *   GET     /academic/people/search?q=      exact username or full email
 *   GET     /academic/contacts              POST { username | email | user_id }
 *   POST    /academic/contacts/:id/accept | decline | block     DELETE /academic/contacts/:id
 *   POST    /academic/people/:id/report     { reason }, read by Zuri support (migration 060)
 *   GET/POST /academic/invites              my contact codes / a new one
 *   GET     /academic/invites/:code         what a code is
 *   POST    /academic/invites/:code/accept  use it (contact or course)
 */

const enc = encodeURIComponent;

export interface PersonCard {
  user_id: string;
  username: string | null;
  name: string | null;
}

export type ContactStatus = 'requested' | 'incoming' | 'accepted' | 'blocked';

export interface ContactDTO extends PersonCard {
  status: ContactStatus;
  since: string | null;
}

export interface InviteDTO {
  code: string;
  kind: 'contact' | 'course';
  target_id: string | null;
  expires_at: string | null;
  uses: number;
  revoked: boolean;
}

export interface GroupCardDTO {
  id: string;
  code: string;
  title: string;
  level: number | null;
  institution_id?: string | null;
  lecturer_user_id?: string | null;
  lecturer_name: string | null;
  members: number;
  my_status: 'requested' | 'invited' | 'active' | null;
  my_role?: 'lecturer' | 'student';
}

export interface InvitePreviewDTO extends InviteDTO {
  from: PersonCard | null;
  group?: GroupCardDTO;
}

export type InviteResult = ({ kind: 'contact' } & ContactDTO) | { kind: 'course'; group: GroupCardDTO };

/** How to show a person: name, else @username. */
export function personLabel(p: Pick<PersonCard, 'name' | 'username'>): string {
  return p.name || (p.username ? `@${p.username}` : 'Zuri user');
}

export function getMe(): Promise<PersonCard> {
  return apiRequest<PersonCard>('/academic/people/me');
}

export function setUsername(username: string | null): Promise<PersonCard> {
  return apiRequest<PersonCard>('/academic/people/me', { method: 'PUT', body: { username } });
}

export async function searchPeople(q: string): Promise<(PersonCard & { contact_status: ContactStatus | null })[]> {
  return (await apiRequest<{ people: (PersonCard & { contact_status: ContactStatus | null })[] }>('/academic/people/search', { query: { q } })).people ?? [];
}

export async function listContacts(): Promise<ContactDTO[]> {
  return (await apiRequest<{ contacts: ContactDTO[] }>('/academic/contacts')).contacts ?? [];
}

/** Ask someone to be a contact, by "@username", a username, or an email. */
export function addContact(who: string): Promise<ContactDTO> {
  const v = who.trim();
  const body = v.includes('@') && !v.startsWith('@') ? { email: v } : { username: v.replace(/^@/, '') };
  return apiRequest<ContactDTO>('/academic/contacts', { method: 'POST', body });
}

export function contactAction(userId: string, action: 'accept' | 'decline' | 'block'): Promise<unknown> {
  return apiRequest(`/academic/contacts/${enc(userId)}/${action}`, { method: 'POST' });
}

/** Report a person to Zuri. */
export function reportPerson(userId: string, reason: string): Promise<unknown> {
  return apiRequest(`/academic/people/${enc(userId)}/report`, { method: 'POST', body: { reason } });
}

/** Removes a contact, cancels a request, or unblocks. */
export function removeContact(userId: string): Promise<unknown> {
  return apiRequest(`/academic/contacts/${enc(userId)}`, { method: 'DELETE' });
}

export async function myInvites(): Promise<InviteDTO[]> {
  return (await apiRequest<{ invites: InviteDTO[] }>('/academic/invites')).invites ?? [];
}

export function newInvite(): Promise<InviteDTO> {
  return apiRequest<InviteDTO>('/academic/invites', { method: 'POST', body: { kind: 'contact' } });
}

export function previewInvite(code: string): Promise<InvitePreviewDTO> {
  return apiRequest<InvitePreviewDTO>(`/academic/invites/${enc(code.trim().toUpperCase())}`);
}

export function acceptInvite(code: string): Promise<InviteResult> {
  return apiRequest<InviteResult>(`/academic/invites/${enc(code.trim().toUpperCase())}/accept`, { method: 'POST' });
}

/** The text sent when sharing an invite code. */
export function inviteMessage(code: string, kind: 'contact' | 'course' = 'contact', courseCode?: string, words = schoolWords('university')): string {
  return kind === 'course'
    ? `Join ${courseCode ?? `my ${words.course}`} on Zuri Learn: open leximobile://i/${code} or enter code ${code} in Join a ${words.course}.`
    : `Add me on Zuri Learn: open leximobile://i/${code} or enter code ${code} in People.`;
}

// ─── An invite opened before signing in ────────────────────────────

const INVITE_KEY = 'zuri.invite-link.v1';
const KEEP_MS = 7 * 24 * 60 * 60_000;

export const rememberInviteLink = (code: string) => saveJSON(INVITE_KEY, { code, at: Date.now() });

/** The invite to answer now that they're signed in, once. */
export async function takeInviteLink(): Promise<string | null> {
  const kept = await loadJSON<{ code: string; at: number }>(INVITE_KEY).catch(() => null);
  if (!kept?.code) return null;
  removeKey(INVITE_KEY);
  return Date.now() - kept.at < KEEP_MS ? kept.code : null;
}
