import { apiRequest, ApiError, currentUser, updateStoredUser } from '@/services/api-client';
import { announceChange } from '@/services/device-sync';
import { isOn } from '@/services/feature-flags';
import { listMemberships } from '@/services/membership-api';
import type { Store } from '../common';
import {
  createProfileAdapter,
  fromServer,
  normaliseLevel,
  normaliseSemester,
  profileChanges,
  PROFILE_KEY,
  userBody,
  type ProfileDetails,
} from '../profile';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return { ...actual, apiRequest: jest.fn(), currentUser: jest.fn(), updateStoredUser: jest.fn(async () => {}) };
});
jest.mock('@/services/device-sync', () => {
  const actual = jest.requireActual('@/services/device-sync');
  return { ...actual, announceChange: jest.fn() };
});
jest.mock('@/services/feature-flags', () => ({ isOn: jest.fn(() => false), askFlag: async () => jest.requireMock('@/services/feature-flags').isOn() }));
jest.mock('@/services/membership-api', () => ({ listMemberships: jest.fn(async () => []) }));

const api = apiRequest as jest.Mock;
const flagOn = isOn as jest.Mock;
const memberships = listMemberships as jest.Mock;
const me = { id: 'u1', email: 'a@b.c', role: 'student' };

function memStore(initial: ProfileDetails): Store<ProfileDetails> & { value: ProfileDetails } {
  const s = {
    value: initial,
    get: () => s.value,
    set: (f: (x: ProfileDetails) => ProfileDetails) => {
      s.value = f(s.value);
    },
  };
  return s;
}

const local = (extra: Partial<ProfileDetails> = {}): ProfileDetails => ({
  studentName: '',
  university: 'Veritas University',
  department: 'Computer Science',
  level: '100L',
  semester: 'First Semester',
  matricNumber: '',
  ...extra,
});

const serverUser = {
  ...me,
  first_name: 'Ada',
  last_name: 'Obi',
  full_name: 'Ada Obi',
  school: 'Veritas University',
  department: 'Mass Communication',
  academic_level: '300',
};

beforeEach(() => {
  api.mockReset();
  flagOn.mockReturnValue(false);
  memberships.mockResolvedValue([]);
  (currentUser as jest.Mock).mockReturnValue(me);
  (updateStoredUser as jest.Mock).mockClear();
  (announceChange as jest.Mock).mockClear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('profile: mapping', () => {
  it('normalises the level and semester the web or older phones send', () => {
    expect(normaliseLevel('300')).toBe('300L');
    expect(normaliseLevel('400 level')).toBe('400L');
    expect(normaliseLevel('200L')).toBe('200L');
    expect(normaliseLevel(undefined)).toBe('');
    expect(normaliseSemester('second')).toBe('Second Semester');
    expect(normaliseSemester('First Semester')).toBe('First Semester');
    expect(normaliseSemester('summer')).toBe('');
  });

  it('reads the account into phone fields and leaves empty ones out', () => {
    const p = fromServer({ ...me, first_name: 'Ada', last_name: 'Obi', school: '', academic_level: '300' }, { semester: 'second' }, [
      { id: 'm1', institution_id: 'veritas_uni', role: 'student', is_default: true, status: 'active', created_at: '', identifier: 'VUG/CSC/21/1' },
    ]);
    expect(p).toEqual({ studentName: 'Ada Obi', level: '300L', semester: 'Second Semester', matricNumber: 'VUG/CSC/21/1' });
  });

  it('only fills an empty matric number, never replaces one', () => {
    expect(profileChanges(local({ matricNumber: 'MINE' }), { matricNumber: 'THEIRS' })).toBeNull();
    expect(profileChanges(local(), { matricNumber: 'THEIRS' })).toEqual({ matricNumber: 'THEIRS' });
  });

  it('builds the PUT /users/me body without empty fields', () => {
    const body = userBody(local({ studentName: 'Ada Nkem Obi', department: ' ' }));
    expect(body).toMatchObject({ first_name: 'Ada', last_name: 'Nkem Obi', school: 'Veritas University', academic_level: '100L' });
    expect(body).not.toHaveProperty('department');
  });
});

describe('profile: catch-up', () => {
  const route = (academic?: any) =>
    api.mockImplementation(async (path: string) => {
      if (path === '/users/me') return { data: serverUser };
      if (path === '/academic/profile') {
        if (academic instanceof Error) throw academic;
        return academic;
      }
      throw new Error(`unexpected ${path}`);
    });

  it('a fresh phone (no name yet) takes the account copy', async () => {
    route();
    const store = memStore(local());
    const meta: Record<string, any> = {};
    await createProfileAdapter(store).catchUp(undefined, { pending: new Set(), meta });
    expect(store.value).toMatchObject({ studentName: 'Ada Obi', department: 'Mass Communication', level: '300L' });
    expect(meta.profileSeen).toBe(true);
    expect(updateStoredUser).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', school: 'Veritas University' }));
  });

  it('brings the semester from the academic profile when it is on, and tolerates a 404', async () => {
    flagOn.mockReturnValue(true);
    route({ semester: 'Second Semester' });
    const store = memStore(local());
    await createProfileAdapter(store).catchUp(undefined, { pending: new Set(), meta: {} });
    expect(store.value.semester).toBe('Second Semester');

    route(new ApiError('server', 'nope', { status: 404 }));
    const other = memStore(local());
    await createProfileAdapter(other).catchUp(undefined, { pending: new Set(), meta: {} });
    expect(other.value.studentName).toBe('Ada Obi');
  });

  it('keeps an edit that is still waiting to upload', async () => {
    route();
    const store = memStore(local({ studentName: 'Ada Obi', department: 'Law' }));
    await createProfileAdapter(store).catchUp(undefined, { pending: new Set([PROFILE_KEY]), meta: { profileSeen: true } });
    expect(store.value.department).toBe('Law');
  });

  it('on the first sync of a phone that already has a profile, keeps it (the upload sends it)', async () => {
    route();
    const store = memStore(local({ studentName: 'Ada Obi', department: 'Law' }));
    const meta: Record<string, any> = {};
    await createProfileAdapter(store).catchUp(undefined, { pending: new Set(), meta });
    expect(store.value.department).toBe('Law');
    // After that, changes made on other devices come in.
    await createProfileAdapter(store).catchUp(undefined, { pending: new Set(), meta });
    expect(store.value.department).toBe('Mass Communication');
  });

  it('fails (so the engine retries) when the account cannot be reached', async () => {
    api.mockRejectedValue(new ApiError('network', 'offline'));
    const store = memStore(local());
    const meta: Record<string, any> = {};
    await expect(createProfileAdapter(store).catchUp(undefined, { pending: new Set(), meta })).rejects.toBeInstanceOf(ApiError);
    expect(meta.profileSeen).toBeUndefined();
  });
});

describe('profile: push', () => {
  it('saves the account, then the academic profile when it is on, and tells other devices', async () => {
    flagOn.mockReturnValue(true);
    api.mockImplementation(async (path: string) => (path === '/users/me' ? { data: serverUser } : {}));
    const store = memStore(local({ studentName: 'Ada Obi', level: '300L', semester: 'Second Semester' }));
    await createProfileAdapter(store).push({ key: PROFILE_KEY });
    const sent = api.mock.calls.map(([p, o]) => ({ p, m: o?.method, b: o?.body }));
    expect(sent[0]).toMatchObject({ p: '/users/me', m: 'PUT', b: { first_name: 'Ada', last_name: 'Obi', academic_level: '300L' } });
    expect(sent[1]).toMatchObject({ p: '/academic/profile', m: 'PUT', b: { level: 300, semester: 'Second Semester' } });
    expect(announceChange).toHaveBeenCalledWith('profile');
  });

  it('a missing academic profile (404) still counts as saved', async () => {
    flagOn.mockReturnValue(true);
    api.mockImplementation(async (path: string) => {
      if (path === '/academic/profile') throw new ApiError('server', 'nope', { status: 404 });
      return { data: serverUser };
    });
    await expect(createProfileAdapter(memStore(local({ studentName: 'Ada' }))).push({ key: PROFILE_KEY })).resolves.toBeUndefined();
  });

  it('throws when offline, so the write stays queued', async () => {
    api.mockRejectedValue(new ApiError('network', 'offline'));
    await expect(createProfileAdapter(memStore(local({ studentName: 'Ada' }))).push({ key: PROFILE_KEY })).rejects.toBeInstanceOf(ApiError);
    expect(announceChange).not.toHaveBeenCalled();
  });

  it('sends nothing until the student has said something, then only that', async () => {
    const blank = { university: '', department: '', level: '' };
    await createProfileAdapter(memStore(local(blank))).push({ key: PROFILE_KEY });
    expect(api).not.toHaveBeenCalled();
    // A level chosen while adding a timetable is saved, name or no name.
    api.mockResolvedValue({ data: serverUser });
    await createProfileAdapter(memStore(local({ ...blank, level: '300L' }))).push({ key: PROFILE_KEY });
    const [path, options] = api.mock.calls[0];
    expect(path).toBe('/users/me');
    expect(options.body).toEqual({ academic_level: '300L', timezone: expect.any(String) });
  });
});
