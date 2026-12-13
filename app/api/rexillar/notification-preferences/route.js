import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { defaultNotificationPreferences, inQuietHours, notificationPreferences } from '@/lib/notification-preferences';
import NotificationPreferences from '@/models/NotificationPreferences';
import WorkspaceMember from '@/models/WorkspaceMember';
import { workspacePolicy } from '@/lib/workspace-policy';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control':'private, no-store' };
const fail = (error, status) => NextResponse.json({ success:false, error }, { status, headers });

async function preferences(request, updating) {
  const { session, response } = await requireSession(request);
  if (response) return response;
  try {
    await dbConnect();
    const member = await WorkspaceMember.findOne({ userId:session.userId }).select('role admissionStatus').lean();
    if (workspacePolicy(session, member).status === 'REVOKED') return fail('Access revoked.', 403);
    const owner = { _id:session.userId };
    if (updating) {
      const values = notificationPreferences(await request.json().catch(() => null));
      if (!values) return fail('Choose valid quiet hours and a time zone.', 400);
      try {
        await NotificationPreferences.updateOne(owner, { $set:values }, { upsert:true });
      } catch (error) {
        if (error.code !== 11000) throw error;
        await NotificationPreferences.updateOne(owner, { $set:values });
      }
      return NextResponse.json({ success:true, data:values, stored:true, quietNow:inQuietHours(values) }, { headers });
    }
    const stored = await NotificationPreferences.findOne(owner).lean();
    const values = notificationPreferences(stored) ?? defaultNotificationPreferences;
    return NextResponse.json({ success:true, data:values, stored:Boolean(stored), quietNow:inQuietHours(values) }, { headers });
  } catch {
    return fail('Could not load notification settings.', 503);
  }
}

export const GET = request => preferences(request, false);
export const PATCH = request => preferences(request, true);
