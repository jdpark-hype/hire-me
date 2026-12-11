import { UUID, allow, db } from '@/lib/store';
import { COMPANY_BY_ID } from '@/lib/companies';

export const runtime = 'nodejs';

/** 추천 공고 클릭을 기록하고 회사 채용 페이지의 원문으로 보냅니다. DB 에 있는 공고 주소로만 이동합니다. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const jobId = u.searchParams.get('j') || '';
  const sid = u.searchParams.get('s') || '';
  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  // 회사 추천 카드: 회사 목록에 있는 채용 페이지로만 보냅니다.
  const co = COMPANY_BY_ID.get(u.searchParams.get('c') || '');
  if (co) {
    if (!allow('go:' + ip, 30)) return new Response('Not found', { status: 404 });
    const supa = db();
    if (supa) await supa.from('job_clicks').insert({ job_id: `company:${co.id}`, sid: UUID.test(sid) ? sid : null });
    return Response.redirect(co.careers, 302);
  }
  const supa = db();
  if (!supa || !jobId || jobId.length > 120 || !allow('go:' + ip, 30)) return new Response('Not found', { status: 404 });
  const { data: job } = await supa.from('jobs').select('url').eq('id', jobId).maybeSingle();
  if (!job || typeof job.url !== 'string' || !job.url.startsWith('https://')) return new Response('Not found', { status: 404 });
  await supa.from('job_clicks').insert({ job_id: jobId, sid: UUID.test(sid) ? sid : null });
  return Response.redirect(job.url, 302);
}
