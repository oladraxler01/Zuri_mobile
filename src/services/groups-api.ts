import { apiRequest } from '@/services/api-client';
import type { GroupCardDTO, InviteDTO, PersonCard } from '@/services/people-api';

/**
 * Course groups: joining a lecturer's course (backend course groups part 2, migration 056).
 *
 *   GET  /academic/groups                    mine (taught, joined, asked, invited)
 *   GET  /academic/groups/find?code=         courses with that code at my school
 *   POST /academic/groups/:id/join | accept | leave
 *   GET  /academic/groups/:id/members        lecturer also sees requests and invites
 *   POST /academic/groups/:id/members/:uid/approve | decline     DELETE …/members/:uid
 *   POST /academic/groups/:id/invite         { usernames, emails }
 *   POST /academic/groups/:id/invite-link    the course's join code
 */

const enc = encodeURIComponent;

export type { GroupCardDTO };
export type MemberStatus = 'requested' | 'invited' | 'active';

export interface MemberDTO extends PersonCard {
  role: 'lecturer' | 'student';
  status: MemberStatus;
  source: 'request' | 'invite' | 'link' | 'school' | null;
  since: string | null;
}

export async function listGroups(): Promise<GroupCardDTO[]> {
  return (await apiRequest<{ groups: GroupCardDTO[] }>('/academic/groups')).groups ?? [];
}

export async function findGroups(code: string): Promise<GroupCardDTO[]> {
  return (await apiRequest<{ groups: GroupCardDTO[] }>('/academic/groups/find', { query: { code: code.trim() } })).groups ?? [];
}

export function groupAction(id: string, action: 'join' | 'accept' | 'leave'): Promise<GroupCardDTO> {
  return apiRequest<GroupCardDTO>(`/academic/groups/${enc(id)}/${action}`, { method: 'POST' });
}

export function getMembers(id: string): Promise<{ course: GroupCardDTO; members: MemberDTO[] }> {
  return apiRequest(`/academic/groups/${enc(id)}/members`);
}

export function decideMember(id: string, userId: string, approve: boolean): Promise<unknown> {
  return apiRequest(`/academic/groups/${enc(id)}/members/${enc(userId)}/${approve ? 'approve' : 'decline'}`, { method: 'POST' });
}

export function removeMember(id: string, userId: string): Promise<unknown> {
  return apiRequest(`/academic/groups/${enc(id)}/members/${enc(userId)}`, { method: 'DELETE' });
}

/** Split typed text ("ada, bayo@uni.edu  @chi") into usernames and emails. */
export function parseInvitees(text: string): { usernames: string[]; emails: string[] } {
  const parts = text.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
  const emails = parts.filter((p) => p.includes('@') && !p.startsWith('@'));
  const usernames = parts.filter((p) => !emails.includes(p)).map((p) => p.replace(/^@/, '')).filter(Boolean);
  return { usernames: [...new Set(usernames)], emails: [...new Set(emails)] };
}

export function inviteMembers(id: string, text: string): Promise<{ invited: string[]; not_found: string[] }> {
  return apiRequest(`/academic/groups/${enc(id)}/invite`, { method: 'POST', body: parseInvitees(text) });
}

export function courseInviteLink(id: string): Promise<InviteDTO> {
  return apiRequest<InviteDTO>(`/academic/groups/${enc(id)}/invite-link`, { method: 'POST' });
}

/** Invite codes are 8 characters from A–Z and 2–9 without I or O; course codes have a space or are shorter. */
export const isInviteCode = (v: string): boolean => /^[A-HJ-NP-Z2-9]{8}$/i.test(v.trim());

export const STATUS_WORD: Record<MemberStatus, string> = {
  requested: 'Asked to join',
  invited: 'Invited',
  active: 'Member',
};
