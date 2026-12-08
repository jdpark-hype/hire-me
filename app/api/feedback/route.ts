import { UUID, allow, db, hash } from '@/lib/store';

export const runtime = 'nodejs';

// 추천 카드의 "관심 있어요 / 별로예요" 반응. 저장에 동의한 대화만 서버에 남깁니다.
export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!allow('fb:' + ip, 30)) return Response.json({ error: 'slow_down' }, { status: 429 });
  let b: any;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: 'bad_request' }, { status: 400 });
  }
  const { sid, token, jobId, verdict } = b || {};
  if (typeof sid !== 'string' || !UUID.test(sid) || typeof token !== 'string' || typeof jobId !== 'string' || jobId.length > 200)
    return Response.json({ error: 'bad_request' }, { status: 400 });
  if (verdict !== 'like' && verdict !== 'dislike') return Response.json({ error: 'bad_request' }, { status: 400 });
  if (b?.consent !== true) return Response.json({ saved: false });
  const supa = db();
  if (!supa) return Response.json({ saved: false });
  const { data: row } = await supa.from('sessions').select('token_hash').eq('id', sid).maybeSingle();
  if (!row || row.token_hash !== hash(token)) return Response.json({ saved: false });
  const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) || null : null);
  const { error } = await supa.from('rec_feedback').insert({
    sid,
    job_id: jobId,
    company: cut(b.company, 100),
    title: cut(b.title, 200),
    verdict,
    reason: cut(b.reason, 300),
  });
  return Response.json({ saved: !error });
}
