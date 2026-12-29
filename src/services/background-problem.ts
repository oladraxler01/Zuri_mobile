import { router, type Href } from 'expo-router';
import { ApiError } from '@/services/api-client';
import { isRecordingBusy } from '@/services/recording/busy';

/**
 * Something sent in the background didn't get through. True when it should simply wait and go again by
 * itself: no connection, Zuri is down, signed out, or the app needs an update. False when trying again won't help.
 */
export function shouldWait(e: unknown): e is ApiError {
  if (!(e instanceof ApiError) || e.kind === 'server' || e.kind === 'still-processing') return false;
  // Only signing in again needs the student, and never in the middle of a recording.
  if (e.kind === 'session-expired' && !isRecordingBusy()) router.push('/status/session-expired' as Href);
  return true;
}
