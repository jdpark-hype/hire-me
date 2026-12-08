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
  const cols = 'id, consent_at, started_at, updated_at, turns, done, covered, job, years, company_type, target_role, confidential, facts, profile, msgs, model';
  const run = (c: string) => supa.from('sessions').select(c).order('updated_at', { ascending: false }).limit(2000);
  let { data, error } = await run(cols + ', recs');
  if (error) ({ data, error } = await run(cols)); // recs 열을 아직 추가하지 않은 DB
  if (error) return Response.json({ error: 'failed', detail: error.message }, { status: 500 });
  const { data: fb } = await supa.from('rec_feedback').select('sid, job_id, company, title, verdict, reason, at').order('at').limit(10000);
  const bySid = new Map<string, any[]>();
  for (const f of fb || []) bySid.set(f.sid, [...(bySid.get(f.sid) || []), f]);
  const sessions = (data || []).map((r: any) => ({ ...r, feedback: bySid.get(r.id) || [] }));
  return Response.json({ sessions }, { headers: { 'Cache-Control': 'no-store' } });
}
