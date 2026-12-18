import { apiRequest } from '@/services/api-client';
import { findGroups, inviteMembers, isInviteCode, parseInvitees } from '@/services/groups-api';

jest.mock('@/services/api-client', () => ({ apiRequest: jest.fn().mockResolvedValue({ groups: [] }) }));
const req = apiRequest as jest.Mock;

describe('groups-api', () => {
  it('splits invitees into usernames and emails', () => {
    expect(parseInvitees('ada, bayo@uni.edu  @chi;ada\n')).toEqual({ usernames: ['ada', 'chi'], emails: ['bayo@uni.edu'] });
    expect(parseInvitees('  ')).toEqual({ usernames: [], emails: [] });
  });

  it('sends the parsed invitees', async () => {
    await inviteMembers('lc_1', '@ada x@y.z');
    expect(req).toHaveBeenLastCalledWith('/academic/groups/lc_1/invite', { method: 'POST', body: { usernames: ['ada'], emails: ['x@y.z'] } });
  });

  it('finds by trimmed code', async () => {
    await findGroups(' CSC 301 ');
    expect(req).toHaveBeenLastCalledWith('/academic/groups/find', { query: { code: 'CSC 301' } });
  });

  it('tells invite codes from course codes', () => {
    expect(isInviteCode('AB23CD45')).toBe(true);
    expect(isInviteCode('CSC 301')).toBe(false);
    expect(isInviteCode('CSC301')).toBe(false);
    expect(isInviteCode('MTH10OIA')).toBe(false);
  });
});
