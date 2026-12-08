import { collectAll } from '@/lib/collect';
import { db, sameKey } from '@/lib/store';

export const runtime = 'nodejs';
export const maxDuration = 300;

// Vercel Cron 은 Authorization: Bearer <CRON_SECRET> 을 보냅니다. /admin 에서는 운영자 키로 실행합니다.
function allowed(req: Request): boolean {
  const cron = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization') || '';
  if (cron && cron.length >= 12 && auth.startsWith('Bearer ') && sameKey(auth.slice(7), cron)) return true;
  const admin = process.env.ADMIN_KEY;
  const given = req.headers.get('x-admin-key') || '';
  return !!admin && admin.length >= 12 && sameKey(given, admin);
}

export async function GET(req: Request) {
  if (!allowed(req)) return Response.json({ error: 'forbidden' }, { status: 403 });
  const supa = db();
  if (!supa) return Response.json({ error: 'no_database' }, { status: 503 });

  const { jobs, report, okPrefixes } = await collectAll();
  const now = new Date().toISOString();
  let saved = 0;
  if (jobs.length) {
    const { error } = await supa
      .from('jobs')
      .upsert(jobs.map((j) => ({ ...j, last_seen: now, active: true })), { onConflict: 'id' });
    if (error) return Response.json({ error: 'save_failed', detail: error.message, report }, { status: 500 });
    saved = jobs.length;
  }
  // 이번 수집에 성공한 출처에서 더 이상 보이지 않는 공고는 내립니다. 실패한 출처의 공고는 건드리지 않습니다.
  let closed = 0;
  for (const prefix of okPrefixes) {
    const { count } = await supa
      .from('jobs')
      .update({ active: false }, { count: 'exact' })
      .like('id', `${prefix}:%`)
      .eq('active', true)
      .lt('last_seen', now);
    closed += count ?? 0;
  }
  const { count: active } = await supa.from('jobs').select('id', { count: 'exact', head: true }).eq('active', true);
  return Response.json({ saved, closed, active: active ?? null, report }, { headers: { 'Cache-Control': 'no-store' } });
}
