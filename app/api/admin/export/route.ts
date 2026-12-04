import { allow, db, sameKey } from '@/lib/store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!allow('admin:' + ip, 10)) return Response.json({ error: 'slow_down' }, { status: 429 });
  const key = process.env.ADMIN_KEY;
  const given = req.headers.get('x-admin-key') || '';
  if (!key || key.length < 12 || !sameKey(given, key)) return Response.json({ error: 'forbidden' }, { status: 403 });
  const supa = db();
  if (!supa) return Response.json({ error: 'no_database' }, { status: 503 });
  const { data, error } = await supa
    .from('sessions')
    .select('id, consent_at, started_at, updated_at, turns, done, covered, job, years, company_type, target_role, confidential, facts, profile, msgs, model')
    .order('updated_at', { ascending: false })
    .limit(2000);
  if (error) return Response.json({ error: 'failed' }, { status: 500 });
  return Response.json({ sessions: data }, { headers: { 'Cache-Control': 'no-store' } });
}
