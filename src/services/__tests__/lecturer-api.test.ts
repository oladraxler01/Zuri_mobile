import { courseFromDTO, levelNumber, to12h, to24h } from '@/services/lecturer-api';

jest.mock('@/services/api-client', () => ({ apiRequest: jest.fn() }));

describe('lecturer-api shapes', () => {
  it('converts phone times to the server 24-hour form and back', () => {
    expect(to24h('09:00 AM')).toBe('09:00');
    expect(to24h('12:30 PM')).toBe('12:30');
    expect(to24h('12:00 AM')).toBe('00:00');
    expect(to24h('02:00 PM')).toBe('14:00');
    expect(to24h('14:15')).toBe('14:15');
    expect(to12h('14:00')).toBe('02:00 PM');
    expect(to12h('00:05')).toBe('12:05 AM');
    expect(to12h(to24h('11:00 AM'))).toBe('11:00 AM');
  });

  it('reads course levels', () => {
    expect(levelNumber('300L')).toBe(300);
    expect(levelNumber('')).toBeNull();
  });

  it('keeps the phone id (client_id) for courses and slots made on this phone', () => {
    const c = courseFromDTO({
      id: 'lc_srv',
      client_id: 'lc_local',
      course_id: 'course_1',
      institution_id: 'veritas_uni',
      code: 'CSC 201',
      title: 'Data Structures',
      level: 200,
      cohort_size: 40,
      cohort_size_source: 'enrolled',
      enrolled_count: 40,
      slots: [{ id: 'ls_1', client_id: null, day: 'Wed', start_time: '10:00', end_time: '12:00', venue: 'LT B' }],
      updated_at: null,
    });
    expect(c).toEqual({
      id: 'lc_local',
      code: 'CSC 201',
      title: 'Data Structures',
      level: '200L',
      cohortSize: 40,
      slots: [{ id: 'ls_1', day: 'Wed', startTime: '10:00 AM', endTime: '12:00 PM', venue: 'LT B' }],
      synced: true,
    });
  });
});
