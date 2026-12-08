// 회사 채용 페이지의 공개 공고 목록을 모읍니다.
// 원칙: 각 회사가 공개한 목록 데이터만 읽고, 하루 한 번, 천천히, 수집기 이름을 밝힙니다.
// 채용 플랫폼(LinkedIn, 원티드, 잡코리아 등)은 대상이 아닙니다.

export type Job = {
  id: string;
  source: string;
  company: string;
  title: string;
  location: string | null;
  employment: string | null;
  url: string;
  snippet: string | null;
};

const UA = 'JamesJobCollector/0.1 (+https://github.com/jdpark-hype/hire-me)';

// 첫 사용자층(PO·PM·서비스 기획)에 맞춘 제목 필터
const INCLUDE = /product|프로덕트|\bPM\b|\bPO\b|\bTPM\b|program manager|project manager|기획|사업 ?개발|서비스 ?매니저/i;
const EXCLUDE = /design|디자이너|engineer|엔지니어|개발자|counsel|scientist|analyst|intern|인턴|어시스턴트|assistant|marketing|마케팅|MD\b|QA|QC/i;
const KOREA = /seoul|korea|pangyo|서울|판교|성남|한국/i;

export const GREENHOUSE_BOARDS: { board: string; company: string }[] = [
  { board: 'moloco', company: '몰로코' },
  { board: 'sendbird', company: '센드버드' },
  { board: 'coupang', company: '쿠팡' },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, cache: 'no-store' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

export function toText(html: string, max = 1500): string {
  const decoded = html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
  return decoded
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export const wanted = (title: string) => INCLUDE.test(title) && !EXCLUDE.test(title);

async function greenhouse(board: string, company: string, perBoard = 40): Promise<Job[]> {
  const list = await getJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs`);
  const picked = (Array.isArray(list?.jobs) ? list.jobs : [])
    .filter((j: any) => typeof j?.title === 'string' && wanted(j.title) && KOREA.test(String(j?.location?.name || '')))
    .slice(0, perBoard);
  const out: Job[] = [];
  for (const j of picked) {
    let snippet: string | null = null;
    try {
      const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${j.id}`);
      if (typeof d?.content === 'string') snippet = toText(d.content);
    } catch {}
    out.push({
      id: `greenhouse:${board}:${j.id}`,
      source: 'greenhouse',
      company,
      title: j.title.trim(),
      location: j.location?.name || null,
      employment: null,
      url: String(j.absolute_url),
      snippet,
    });
    await sleep(300);
  }
  return out;
}

async function kakao(): Promise<Job[]> {
  const out: Job[] = [];
  for (const part of ['BUSINESS_SERVICES', 'TECHNOLOGY']) {
    let totalPage = 1;
    for (let page = 1; page <= Math.min(totalPage, 8); page++) {
      const data = await getJson(
        `https://careers.kakao.com/public/api/job-list?skillSet=&page=${page}&company=ALL&part=${part}&employeeType=&keyword=`,
      );
      totalPage = Number(data?.totalPage) || 1;
      for (const j of Array.isArray(data?.jobList) ? data.jobList : []) {
        const title = String(j?.jobOfferTitle || '').trim();
        if (!j?.realId || j?.closeFlag || !wanted(title)) continue;
        const body = [j.introduction, j.workContentDesc, j.qualification].filter((x) => typeof x === 'string').join(' ');
        out.push({
          id: `kakao:${j.realId}`,
          source: 'kakao',
          company: String(j.companyName || '카카오').trim(),
          title,
          location: j.locationName || null,
          employment: j.employeeTypeName || null,
          url: `https://careers.kakao.com/jobs/${j.realId}`,
          snippet: toText(body),
        });
      }
      await sleep(400);
    }
  }
  return out;
}

export async function collectAll(): Promise<{ jobs: Job[]; report: Record<string, string>; okPrefixes: string[] }> {
  const jobs: Job[] = [];
  const okPrefixes: string[] = [];
  const report: Record<string, string> = {};
  for (const { board, company } of GREENHOUSE_BOARDS) {
    try {
      const got = await greenhouse(board, company);
      jobs.push(...got);
      report[company] = `${got.length}건`;
      okPrefixes.push(`greenhouse:${board}`);
    } catch (e) {
      report[company] = `실패: ${e instanceof Error ? e.message.slice(0, 80) : 'error'}`;
    }
  }
  try {
    const got = await kakao();
    jobs.push(...got);
    report['카카오'] = `${got.length}건`;
    okPrefixes.push('kakao');
  } catch (e) {
    report['카카오'] = `실패: ${e instanceof Error ? e.message.slice(0, 80) : 'error'}`;
  }
  const seen = new Set<string>();
  return { jobs: jobs.filter((j) => (seen.has(j.id) ? false : (seen.add(j.id), true))), report, okPrefixes };
}
