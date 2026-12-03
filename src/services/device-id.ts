import { loadJSON, saveJSON } from '@/utils/storage';

/**
 * This phone's id for live sync. Sent as `X-Device-ID` on every write, so the
 * server's `<area>.changed` events carry it and this phone can ignore its own
 * changes. Kept out of device-sync.ts so api-client can use it without an
 * import cycle.
 */
export const DEVICE_KEY = 'zuri.device-id.v1';

let deviceId = '';

export const deviceIdReady: Promise<string> = loadJSON<string>(DEVICE_KEY).then((saved) => {
  deviceId = saved || `dev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  if (!saved) saveJSON(DEVICE_KEY, deviceId);
  return deviceId;
});

/** The id, or '' in the moment before it has been read from storage. */
export function currentDeviceId(): string {
  return deviceId;
}
