import { apiRequest } from '@/services/api-client';
import { acceptInvite, addContact, inviteMessage, personLabel } from '@/services/people-api';

jest.mock('@/services/api-client', () => ({ apiRequest: jest.fn().mockResolvedValue({}) }));
const req = apiRequest as jest.Mock;

describe('people-api', () => {
  beforeEach(() => req.mockClear());

  it('labels a person by name, then username', () => {
    expect(personLabel({ name: 'Ada Obi', username: 'ada' })).toBe('Ada Obi');
    expect(personLabel({ name: null, username: 'ada' })).toBe('@ada');
    expect(personLabel({ name: null, username: null })).toBe('Zuri user');
  });

  it('adds by email or by username', async () => {
    await addContact('ada@uni.edu');
    expect(req).toHaveBeenLastCalledWith('/academic/contacts', { method: 'POST', body: { email: 'ada@uni.edu' } });
    await addContact(' @ada_obi ');
    expect(req).toHaveBeenLastCalledWith('/academic/contacts', { method: 'POST', body: { username: 'ada_obi' } });
  });

  it('uppercases invite codes and builds the share text', async () => {
    await acceptInvite(' ab12cd34 ');
    expect(req).toHaveBeenLastCalledWith('/academic/invites/AB12CD34/accept', { method: 'POST' });
    expect(inviteMessage('AB12CD34')).toContain('leximobile://i/AB12CD34');
    expect(inviteMessage('AB12CD34', 'course', 'CSC 301')).toContain('Join CSC 301');
  });
});
