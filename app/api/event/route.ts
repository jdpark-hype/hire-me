import { UUID, allow, db } from '@/lib/store';

export const runtime = 'nodejs';

const NAMES = new Set(['start', 'answer', 'recs', 'novel']);

// 내용 없는 익명 이용 기록(시작, 첫 답변, 추천 확인, "몰랐던 공고" 응답). 대화 내용은 받지 않습니다.
export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!allow('ev:' + ip, 40)) return Response.json({ ok: false }, { status: 429 });
  let b: any;
  try {
    b = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (!NAMES.has(b?.name) || typeof b?.sid !== 'string' || !UUID.test(b.sid)) return Response.json({ ok: false }, { status: 400 });
  const supa = db();
  if (!supa) return Response.json({ ok: false });
  const ref = typeof b.ref === 'string' && /^[\w가-힣-]{1,40}$/.test(b.ref) ? b.ref : null;
  const value = typeof b.value === 'string' && /^[\w-]{1,20}$/.test(b.value) ? b.value : null;
  const { error } = await supa.from('events').insert({ name: b.name, sid: b.sid, ref, value });
  return Response.json({ ok: !error });
}
