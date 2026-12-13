import { afterEach, expect, it, vi } from 'vitest';
import { defaultNotificationPreferences, inQuietHours, notificationPreferences } from '@/lib/notification-preferences';
import { GET, PATCH } from '@/app/api/rexillar/notification-preferences/route';
import WorkspaceMember from '@/models/WorkspaceMember';
import NotificationPreferences from '@/models/NotificationPreferences';

vi.mock('@/lib/mongodb', () => ({ default:vi.fn() }));
vi.mock('@/lib/require-session', () => ({ requireSession:async()=>({session:{userId:'signed-in'}}) }));
vi.mock('@/models/WorkspaceMember', () => ({ default:{findOne:vi.fn()} }));
vi.mock('@/models/NotificationPreferences', () => ({ default:{findOne:vi.fn(),updateOne:vi.fn()} }));

const overnight = { ...defaultNotificationPreferences, quietEnabled:true, timeZone:'Asia/Kolkata' };
afterEach(() => vi.resetAllMocks());

it('handles quiet hours across midnight using the configured local clock', () => {
  for (const [timestamp, expected] of [
    ['2026-12-13T16:29:00Z', false], ['2026-12-13T16:30:00Z', true],
    ['2026-12-14T00:00:00Z', true], ['2026-12-14T01:30:00Z', false],
  ]) expect(inQuietHours(overnight, new Date(timestamp))).toBe(expected);
});

it('validates time zone, boundaries, and a privacy-preserving default', () => {
  expect(defaultNotificationPreferences.hideSender).toBe(true);
  expect(notificationPreferences({ ...overnight, timeZone:'Not/AZone' })).toBeNull();
  expect(notificationPreferences({ ...overnight, quietStart:'24:00' })).toBeNull();
  expect(notificationPreferences({ ...overnight, quietStart:overnight.quietEnd })).toBeNull();
  expect(notificationPreferences(overnight)).toEqual(overnight);
});

it('keeps stored notification settings scoped to the session and denies revoked users', async () => {
  WorkspaceMember.findOne.mockReturnValueOnce({select:()=>({lean:async()=>({admissionStatus:'ADMITTED'})})})
    .mockReturnValueOnce({select:()=>({lean:async()=>({admissionStatus:'REVOKED'})})});
  const response = await PATCH({json:async()=>({ ...overnight, userId:'other-account' })});
  expect(response.status).toBe(200);
  expect(NotificationPreferences.updateOne).toHaveBeenCalledWith({ _id:'signed-in' }, { $set:overnight }, { upsert:true });
  expect((await GET({})).status).toBe(403);
  expect(NotificationPreferences.findOne).not.toHaveBeenCalled();
});
