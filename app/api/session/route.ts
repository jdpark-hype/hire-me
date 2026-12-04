import { UUID, allow, db, hash } from '@/lib/store';

export const runtime = 'nodejs';

/** 본인이 저장한 기록 삭제: 세션 id 와 그 브라우저가 가진 토큰이 모두 맞아야 합니다. */
export async function DELETE(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!allow(ip)) return Response.json({ error: 'slow_down' }, { status: 429 });
  let body: any;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'bad_request' }, { status: 400 });
  }
  const sids: unknown = body?.sids;
  const token: unknown = body?.token;
  if (!Array.isArray(sids) || sids.length === 0 || sids.length > 50 || typeof token !== 'string') {
    return Response.json({ error: 'bad_request' }, { status: 400 });
  }
  const ids = sids.filter((s): s is string => typeof s === 'string' && UUID.test(s));
  const supa = db();
  if (!supa) return Response.json({ ok: true, deleted: 0 });
  const { error, count } = await supa.from('sessions').delete({ count: 'exact' }).in('id', ids).eq('token_hash', hash(token));
  if (error) return Response.json({ error: 'failed' }, { status: 500 });
  return Response.json({ ok: true, deleted: count ?? 0 });
}
