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
  role: Role;
};

const UA = 'JamesJobCollector/0.2 (+https://github.com/jdpark-hype/hire-me)';

// 제품팀 직군만 모읍니다: 프로덕트, 데이터, 디자인, 엔지니어링(개발 전반)
export type Role = 'product' | 'data' | 'design' | 'engineering';
export const ROLE_LABEL: Record<Role, string> = { product: '프로덕트', data: '데이터', design: '디자인', engineering: '엔지니어링' };

const EXCLUDE = /intern|인턴|어시스턴트|assistant|marketing|마케팅|\bMD\b|sales|세일즈|영업|recruit|리크루터|채용 ?담당|counsel|legal|법무|회계|accounting|감사/i;
const PRODUCT_TITLE = /product (owner|manager|lead)|프로덕트 ?(오너|매니저)|\bPO\b|\bPM\b|\bTPM\b/i;
const R_DESIGN = /designer|디자이너|디자인|\bUX\b|UX\/UI|UI\/UX/i;
const R_DATA = /data|데이터|analytics|scientist|machine learning|머신 ?러닝|\bML\b|\bAI\b|\bLLM\b|analyst|분석가|research engineer/i;
const R_ENG = /engineer|엔지니어|developer|개발자|개발|\bSRE\b|devops|frontend|backend|프론트엔드|백엔드|\biOS\b|android|안드로이드|\bQA\b|security|보안|architect|아키텍트|\bDBA\b/i;
const R_PRODUCT = /product|프로덕트|\bPM\b|\bPO\b|\bTPM\b|서비스 ?기획|기획자|program manager|technical project manager/i;

/** 제목으로 직군을 정합니다. 제품팀 직군이 아니면 null. */
export function roleOf(title: string): Role | null {
  if (EXCLUDE.test(title)) return null;
  if (/사업 ?개발|business development|\bBD\b/i.test(title)) return PRODUCT_TITLE.test(title) ? 'product' : null;
  if (R_DESIGN.test(title) && !/engineer|엔지니어|개발/i.test(title)) return 'design';
  if (PRODUCT_TITLE.test(title)) return 'product';
  if (R_DATA.test(title)) return 'data';
  if (R_ENG.test(title)) return 'engineering';
  if (R_PRODUCT.test(title)) return 'product';
  return null;
}

/** 후보자 프로필 문장에서 원하는 직군을 찾습니다. 여러 개일 수 있습니다. */
export function rolesIn(text: string): Role[] {
  const out: Role[] = [];
  if (R_PRODUCT.test(text) || /기획|PO|PM/.test(text)) out.push('product');
  if (R_DATA.test(text) || /분석/.test(text)) out.push('data');
  if (R_DESIGN.test(text)) out.push('design');
  if (R_ENG.test(text)) out.push('engineering');
  return out;
}

const KOREA = /seoul|korea|pangyo|서울|판교|성남|한국/i;

export const GREENHOUSE_BOARDS: { board: string; company: string }[] = [
  { board: 'moloco', company: '몰로코' },
  { board: 'sendbird', company: '센드버드' },
  { board: 'coupang', company: '쿠팡' },
  { board: 'daangn', company: '당근' },
  { board: 'krafton', company: '크래프톤' },
  { board: 'furiosaai', company: '퓨리오사AI' },
];

// Ashby 공개 채용 API를 쓰는 회사 중 서울 근무 공고가 있는 곳
export const ASHBY_ORGS: { org: string; company: string }[] = [
  { org: 'twelve-labs', company: '트웰브랩스' },
  { org: 'airwallex', company: '에어월렉스' },
  { org: 'openai', company: 'OpenAI' },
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

async function greenhouse(board: string, company: string): Promise<Job[]> {
  // content=true 로 목록과 본문을 한 번에 받습니다(공고마다 따로 요청하지 않음).
  const list = await getJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
  const out: Job[] = [];
  for (const j of Array.isArray(list?.jobs) ? list.jobs : []) {
    if (typeof j?.title !== 'string' || !KOREA.test(String(j?.location?.name || ''))) continue;
    const role = roleOf(j.title);
    if (!role) continue;
    out.push({
      id: `greenhouse:${board}:${j.id}`,
      source: 'greenhouse',
      company,
      title: j.title.trim(),
      location: j.location?.name || null,
      employment: null,
      url: String(j.absolute_url),
      snippet: typeof j.content === 'string' ? toText(j.content) : null,
      role,
    });
  }
  return out;
}

async function ashby(org: string, company: string): Promise<Job[]> {
  const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${org}`);
  const out: Job[] = [];
  for (const j of Array.isArray(data?.jobs) ? data.jobs : []) {
    if (!j?.id || typeof j?.title !== 'string' || j?.isListed === false) continue;
    const locs = [j.location, ...(Array.isArray(j.secondaryLocations) ? j.secondaryLocations.map((x: any) => x?.location) : [])]
      .filter((x) => typeof x === 'string');
    const kr = locs.find((x: string) => KOREA.test(x));
    if (!kr) continue;
    const role = roleOf(j.title);
    if (!role || typeof j.jobUrl !== 'string' || !j.jobUrl.startsWith('https://')) continue;
    out.push({
      id: `ashby:${org}:${j.id}`,
      source: 'ashby',
      company,
      title: j.title.trim(),
      location: kr,
      employment: j.employmentType === 'FullTime' ? '정규직' : j.employmentType === 'Contract' ? '계약직' : null,
      url: j.jobUrl,
      snippet: typeof j.descriptionPlain === 'string' ? toText(j.descriptionPlain) : null,
      role,
    });
  }
  return out;
}

const meta = (job: any, needle: string) =>
  (Array.isArray(job?.metadata) ? job.metadata : []).find((m: any) => typeof m?.name === 'string' && m.name.includes(needle))?.value;

async function toss(): Promise<Job[]> {
  // 토스 채용 페이지(toss.im/career)가 쓰는 공개 목록. 계열사 공고가 함께 옵니다.
  const data = await getJson('https://api-public.toss.im/api/v3/ipd-eggnog/career/job-groups');
  const out: Job[] = [];
  for (const g of Array.isArray(data?.success) ? data.success : []) {
    const j = g?.primary_job;
    if (!j?.id || typeof j?.title !== 'string') continue;
    if (meta(j, '미노출') === true) continue;
    const loc = String(j?.location?.name || '');
    if (loc && !KOREA.test(loc)) continue;
    const title = j.title.trim();
    if (EXCLUDE.test(title)) continue;
    const cat = String(meta(j, '대분류') || '');
    let role: Role | null = null;
    if (/디자인|design/i.test(cat)) role = 'design';
    else if (/데이터|data|AI/i.test(cat)) role = 'data';
    else if (/프로덕트|product/i.test(cat)) role = 'product';
    else if (/엔지니어링|engineering/i.test(cat)) role = 'engineering';
    else if (/보안|security/i.test(cat)) role = roleOf(title) === 'engineering' ? 'engineering' : null;
    else if (!cat) role = roleOf(title);
    if (!role) continue;
    const url = typeof j.absolute_url === 'string' && j.absolute_url.startsWith('https://toss.im/')
      ? j.absolute_url
      : `https://toss.im/career/job-detail?job_id=${j.id}`;
    const jd = meta(j, 'Job Description');
    const company = String(meta(j, '자회사') || j.company_name || '토스').trim();
    out.push({
      id: `toss:${j.id}`,
      source: 'toss',
      company: company === 'Toss' ? '토스' : company,
      title,
      location: loc || '서울',
      employment: typeof meta(j, 'Employment_Type') === 'string' ? meta(j, 'Employment_Type') : null,
      url,
      snippet: typeof jd === 'string' ? toText(jd.replace(/[#*_>`]/g, ' ')) : null,
      role,
    });
  }
  return out;
}

async function kakao(): Promise<Job[]> {
  const out: Job[] = [];
  for (const part of ['TECHNOLOGY', 'DESIGN', 'BUSINESS_SERVICES']) {
    let totalPage = 1;
    for (let page = 1; page <= Math.min(totalPage, 10); page++) {
      const data = await getJson(
        `https://careers.kakao.com/public/api/job-list?skillSet=&page=${page}&company=ALL&part=${part}&employeeType=&keyword=`,
      );
      totalPage = Number(data?.totalPage) || 1;
      for (const j of Array.isArray(data?.jobList) ? data.jobList : []) {
        const title = String(j?.jobOfferTitle || '').trim();
        const role = roleOf(title);
        if (!j?.realId || j?.closeFlag || !role) continue;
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
          role,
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
  for (const { org, company } of ASHBY_ORGS) {
    try {
      const got = await ashby(org, company);
      jobs.push(...got);
      report[company] = `${got.length}건`;
      okPrefixes.push(`ashby:${org}`);
    } catch (e) {
      report[company] = `실패: ${e instanceof Error ? e.message.slice(0, 80) : 'error'}`;
    }
  }
  try {
    const got = await toss();
    jobs.push(...got);
    report['토스'] = `${got.length}건`;
    okPrefixes.push('toss');
  } catch (e) {
    report['토스'] = `실패: ${e instanceof Error ? e.message.slice(0, 80) : 'error'}`;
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
  const uniq = jobs.filter((j) => (seen.has(j.id) ? false : (seen.add(j.id), true)));
  const byRole = (Object.keys(ROLE_LABEL) as Role[]).map((r) => `${ROLE_LABEL[r]} ${uniq.filter((j) => j.role === r).length}`);
  report['직군'] = byRole.join(' · ');
  return { jobs: uniq, report, okPrefixes };
}
