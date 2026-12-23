import { messageFrom } from '@/services/api-client';

describe('messageFrom', () => {
  it('reads the gateway shapes', () => {
    expect(messageFrom({ message: 'Course not found' })).toBe('Course not found');
    expect(messageFrom({ error: { message: 'Daily AI quota exceeded' } })).toBe('Daily AI quota exceeded');
    expect(messageFrom({ error: 'Not allowed' })).toBe('Not allowed');
  });

  it('reads FastAPI detail strings and objects', () => {
    expect(messageFrom({ detail: 'Email already registered' })).toBe('Email already registered');
    expect(messageFrom({ detail: { message: 'Group is full' } })).toBe('Group is full');
  });

  it('turns FastAPI validation errors into one readable line', () => {
    expect(
      messageFrom({ detail: [{ loc: ['body', 'start_time'], msg: 'Field required', type: 'missing' }] })
    ).toBe('Start time: Field required');
    expect(messageFrom({ detail: [{ loc: ['body'], msg: 'Value error, End must be after start' }] })).toBe('End must be after start');
  });

  it('gives nothing for empty or unknown bodies', () => {
    expect(messageFrom(null)).toBeUndefined();
    expect(messageFrom({ detail: '  ' })).toBeUndefined();
    expect(messageFrom({ detail: [] })).toBeUndefined();
    expect(messageFrom({ foo: 1 })).toBeUndefined();
  });
});
