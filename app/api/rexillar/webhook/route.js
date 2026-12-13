import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { webhookValid, syncRexillarRepositories, REXILLAR_ORG } from '@/lib/rexillar';
import WebhookDelivery from '@/models/WebhookDelivery';

const handled = new Set(['pull_request', 'issues', 'pull_request_review', 'repository']);
export async function POST(request) {
  const raw = await request.text();
  const deliveryId = request.headers.get('x-github-delivery');
  const event = request.headers.get('x-github-event') || '';
  const fail = (error, status) => NextResponse.json({ success: false, error }, { status });
  if (!webhookValid(raw, request.headers.get('x-hub-signature-256'))) return fail('Invalid webhook signature', 401);
  if (!deliveryId) return fail('Missing delivery id', 400);
  if (!handled.has(event)) return NextResponse.json({ success: true, ignored: true });
  let payload;
  try { payload = JSON.parse(raw); } catch { return fail('Invalid event', 400); }
  const repo = payload?.repository;
  if (repo?.owner?.login?.toLowerCase() !== REXILLAR_ORG.toLowerCase() || !/^[\w-][\w.-]*$/.test(repo.name || '')) {
    return fail('Unsupported repository', 400);
  }
  await dbConnect();
  if (await WebhookDelivery.exists({ deliveryId })) return NextResponse.json({ success: true, duplicate: true });
  try {
    // Re-read current GitHub state instead of replaying a possibly out-of-order payload.
    const result = await syncRexillarRepositories(REXILLAR_ORG, repo.name);
    if (!result.complete) return fail('Refresh failed. Redeliver this event.', 503);
    await WebhookDelivery.create({ deliveryId, event });
    return NextResponse.json({ success: true, refreshed: result.repositories.length > 0 });
  } catch (error) {
    if (error.code === 11000) return NextResponse.json({ success: true, duplicate: true });
    return fail('Refresh failed. Redeliver this event.', 503);
  }
}
