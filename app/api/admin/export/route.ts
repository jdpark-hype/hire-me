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
  // 퍼널: 익명 이용 기록 + 클릭 + 반응을 sid 기준으로 셉니다.
  const [{ data: ev }, { data: clicks }] = await Promise.all([
    supa.from('events').select('name, sid, ref, value').order('at').limit(50000),
    supa.from('job_clicks').select('sid, job_id').limit(50000),
  ]);
  const set = (name: string) => new Set((ev || []).filter((e: any) => e.name === name).map((e: any) => e.sid));
  const started = set('start');
  const answered = set('answer');
  const sawRecs = new Set((ev || []).filter((e: any) => e.name === 'recs' && e.value !== '0').map((e: any) => e.sid));
  const clicked = new Set((clicks || []).map((c: any) => c.sid).filter(Boolean));
  const liked = new Set((fb || []).filter((f: any) => f.verdict === 'like').map((f: any) => f.sid));
  const novel = new Map<string, string>();
  for (const e of ev || []) if ((e as any).name === 'novel') novel.set((e as any).sid, (e as any).value);
  const refOf = new Map<string, string>();
  for (const e of ev || []) if ((e as any).ref && !refOf.has((e as any).sid)) refOf.set((e as any).sid, (e as any).ref);
  const byRef: Record<string, { start: number; recs: number; click: number }> = {};
  for (const sid of started) {
    const r = refOf.get(sid) || '(없음)';
    byRef[r] ??= { start: 0, recs: 0, click: 0 };
    byRef[r].start++;
    if (sawRecs.has(sid)) byRef[r].recs++;
    if (clicked.has(sid)) byRef[r].click++;
  }
  const funnel = {
    start: started.size,
    answer: answered.size,
    recs: sawRecs.size,
    click: [...sawRecs].filter((x) => clicked.has(x)).length,
    like: [...sawRecs].filter((x) => liked.has(x)).length,
    novelYes: [...novel.values()].filter((v) => v === 'yes').length,
    novelNo: [...novel.values()].filter((v) => v === 'no').length,
    clicksTotal: (clicks || []).length,
    byRef,
  };
  return Response.json({ sessions, funnel }, { headers: { 'Cache-Control': 'no-store' } });
}
