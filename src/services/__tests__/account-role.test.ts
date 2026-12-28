import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  chooseRole,
  destinationAfterSignIn,
  isSchoolAdminRole,
  managedSchool,
  membershipForRole,
  openableRoles,
  rememberRole,
  roleFromAccess,
  roleFromServer,
  teachingMembership,
} from '../account-role';
import { isExistingAccountError } from '../auth-api';
import { ApiError } from '../api-client';
import { listMemberships } from '../membership-api';
import { FEATURES } from '@/constants/features';

// Every app open, as before the student-only launch. The lock has its own tests (student-only-launch.test.tsx).
beforeEach(() => {
  FEATURES.studentOnlyLaunch = false;
});

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('../membership-api', () => ({ listMemberships: jest.fn() }));

const mockList = listMemberships as jest.Mock;
const user = (role = 'student') => ({ id: 'u1', email: 'a@b.c', role }) as any;
const m = (role: string, status = 'active') => ({ role, status });

describe('roleFromServer', () => {
  it('opens School Board only for a school admin', () => {
    expect(roleFromServer('institution_admin', [])).toBe('institution');
    expect(roleFromServer('student', [m('department_admin')])).toBe('institution');
    expect(isSchoolAdminRole('HOD')).toBe(false);
  });

  it('ignores a pending or suspended admin membership', () => {
    expect(roleFromServer('student', [m('institution_admin', 'pending')])).toBeNull();
    expect(roleFromServer('student', [m('institution_admin', 'suspended')])).toBeNull();
  });

  it('treats a pending lecturer request as a lecturer', () => {
    expect(roleFromServer('student', [m('lecturer', 'pending')])).toBe('lecturer');
    expect(roleFromServer('student', [m('lecturer', 'suspended')])).toBeNull();
  });

  it('says student only with an active student membership', () => {
    expect(roleFromServer('student', [m('student')])).toBe('student');
    expect(roleFromServer('student', [])).toBeNull();
  });
});

describe('which school', () => {
  const at = (id: string, role: string, status = 'active', is_default = false) => ({ role, status, institution_id: id, is_default });

  it('is the active admin membership, and an approved teaching one before a waiting one', () => {
    expect(managedSchool([at('a', 'student'), at('b', 'institution_admin', 'pending'), at('c', 'faculty_admin')])?.institution_id).toBe('c');
    expect(managedSchool([at('a', 'lecturer')])).toBeNull();
    expect(teachingMembership([at('a', 'lecturer', 'pending'), at('b', 'lecturer')])?.institution_id).toBe('b');
  });

  it('follows the app that is open', () => {
    const all = [at('uni', 'student'), at('sec', 'lecturer'), at('run', 'institution_admin')];
    expect(membershipForRole(all, 'student')?.institution_id).toBe('uni');
    expect(membershipForRole(all, 'lecturer')?.institution_id).toBe('sec');
    expect(membershipForRole(all, 'institution')?.institution_id).toBe('run');
    expect(membershipForRole([at('sec', 'lecturer')], 'student')).toBeNull();
    expect(membershipForRole([], 'lecturer')).toBeNull();
  });
});

describe('chooseRole', () => {
  it('lets the server win for lecturer and School Board', () => {
    expect(chooseRole('institution', 'student')).toBe('institution');
    expect(chooseRole('lecturer', 'student')).toBe('lecturer');
  });

  it('never opens School Board on the phone’s word alone', () => {
    expect(chooseRole(null, 'institution')).toBeNull();
    expect(chooseRole('student', 'institution')).toBe('student');
  });

  it('reuses the remembered role otherwise', () => {
    expect(chooseRole(null, 'lecturer')).toBe('lecturer');
    expect(chooseRole('student', null)).toBe('student');
  });
});

describe('the accounts the server lists', () => {
  const access = (types: string[], children = 0) => ({ accounts: types.map((type) => ({ type })), children }) as any;

  it('opens the school app first, or the one last used if it is still theirs', () => {
    expect(openableRoles(access(['lecturer', 'school'], 1))).toEqual(['institution', 'lecturer', 'parent']);
    expect(roleFromAccess(access(['lecturer', 'school']), null)).toBe('institution');
    expect(roleFromAccess(access(['lecturer', 'school']), 'lecturer')).toBe('lecturer');
    expect(roleFromAccess(access([], 1), null)).toBe('parent');
  });

  it('decides nothing when the role was taken away or the server is older', () => {
    expect(roleFromAccess(access(['lecturer']), 'institution')).toBeNull();
    expect(roleFromAccess(null, 'student')).toBeNull();
    expect(roleFromAccess(access([], 1), 'student')).toBeNull();
  });
});

describe('destinationAfterSignIn', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockList.mockReset();
  });

  it('signing back in reopens the remembered app', async () => {
    mockList.mockResolvedValue([]);
    await rememberRole('u1', 'student');
    const dest = await destinationAfterSignIn(user(), { freshStart: false, lecturerSetUp: false });
    expect(dest).toEqual({ role: 'student', href: '/(tabs)' });
  });

  it('a remembered School Board role without the server role goes through setup', async () => {
    mockList.mockResolvedValue([]);
    await rememberRole('u1', 'institution');
    const dest = await destinationAfterSignIn(user(), { freshStart: false, lecturerSetUp: false });
    expect(dest).toEqual({ role: null, href: '/onboarding/institution' });
  });

  it('a server admin opens School Board, even on a new phone', async () => {
    mockList.mockResolvedValue([]);
    const dest = await destinationAfterSignIn(user('institution_admin'), { freshStart: true, lecturerSetUp: false });
    expect(dest).toEqual({ role: 'institution', href: '/institution' });
  });

  it('a lecturer not set up on this phone goes to lecturer setup', async () => {
    mockList.mockResolvedValue([m('lecturer', 'pending')]);
    const dest = await destinationAfterSignIn(user(), { freshStart: false, lecturerSetUp: false });
    expect(dest.href).toBe('/onboarding/lecturer-setup');
  });

  it('still routes when the membership list fails', async () => {
    mockList.mockRejectedValue(new Error('offline'));
    const dest = await destinationAfterSignIn(user(), { freshStart: false, lecturerSetUp: false, currentRole: 'student' });
    expect(dest).toEqual({ role: 'student', href: '/(tabs)' });
  });
});

describe('isExistingAccountError', () => {
  it('is the server’s 409 on sign-up, not its wording', () => {
    expect(isExistingAccountError(new ApiError('server', 'email already registered', { status: 409 }))).toBe(true);
    expect(isExistingAccountError(new ApiError('server', 'already exists', { status: 400 }))).toBe(false);
    expect(isExistingAccountError(new Error('email already registered'))).toBe(false);
  });
});
