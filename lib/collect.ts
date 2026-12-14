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

// 모으는 직군: 제품팀(프로덕트, 데이터, 디자인, 엔지니어링)과 비즈니스(세일즈, 사업개발, 전략, 마케팅)
export type Role = 'product' | 'data' | 'design' | 'engineering' | 'sales' | 'bd' | 'strategy' | 'marketing';
export const ROLE_LABEL: Record<Role, string> = {
  product: '프로덕트',
  data: '데이터',
  design: '디자인',
  engineering: '엔지니어링',
  sales: '세일즈',
  bd: '사업개발',
  strategy: '전략',
  marketing: '마케팅',
};

const EXCLUDE = /intern|인턴|어시스턴트|assistant|\bMD\b|recruit|리크루터|채용 ?담당|talent acquisition|counsel|legal|법무|회계|accounting|감사|payroll|급여/i;
const PRODUCT_TITLE = /product (owner|manager|lead)|프로덕트 ?(오너|매니저)|\bPO\b|\bPM\b|\bTPM\b/i;
const R_DESIGN = /designer|디자이너|디자인|\bUX\b|UX\/UI|UI\/UX/i;
const R_DATA = /data|데이터|analytics|scientist|machine learning|머신 ?러닝|\bML\b|\bAI\b|\bLLM\b|analyst|분석가|research engineer/i;
const R_ENG = /engineer|엔지니어|developer|개발자|개발|\bSRE\b|devops|frontend|backend|프론트엔드|백엔드|\biOS\b|android|안드로이드|\bQA\b|security|보안|architect|아키텍트|\bDBA\b/i;
const R_PRODUCT = /product|프로덕트|\bPM\b|\bPO\b|\bTPM\b|서비스 ?기획|기획자|program manager|technical project manager/i;
const R_BD = /business development|사업 ?개발|\bBD\b|partnership|파트너십|제휴|alliance/i;
const R_SALES = /sales|세일즈|영업|account (executive|manager|director)|\bAE\b|\bSDR\b|\bBDR\b|key account|customer success|고객 성공/i;
const R_MARKETING = /marketing|마케팅|marketer|마케터|\bbrand\b|브랜드|\bPR\b|홍보|communications?\b|커뮤니케이션|growth/i;
const R_STRATEGY = /strategy|strategic|consultant|consulting|컨설턴트|컨설팅|전략|사업 ?기획|경영 ?기획|bizops|business operations|corporate development|\bM&A\b|chief of staff/i;

/** 제목으로 직군을 정합니다. 모으지 않는 직군이면 null. */
export function roleOf(title: string): Role | null {
  if (EXCLUDE.test(title)) return null;
  if (R_DESIGN.test(title) && !/engineer|엔지니어|개발자/i.test(title) && !/브랜드 ?마케|brand market/i.test(title)) return 'design';
  if (PRODUCT_TITLE.test(title)) return 'product';
  if (R_BD.test(title)) return 'bd';
  if (R_DATA.test(title) && !R_SALES.test(title) && !R_MARKETING.test(title)) return 'data';
  if (R_ENG.test(title) && !/사업 ?개발/.test(title)) return 'engineering';
  if (R_SALES.test(title)) return 'sales';
  if (R_MARKETING.test(title)) return 'marketing';
  if (R_STRATEGY.test(title)) return 'strategy';
  if (R_DATA.test(title)) return 'data';
  if (R_PRODUCT.test(title)) return 'product';
  return null;
}

/** 후보자 프로필 문장에서 원하는 직군을 찾습니다. 여러 개일 수 있습니다. */
export function rolesIn(text: string): Role[] {
  const out: Role[] = [];
  const t = text.replace(/사업 ?개발/g, ' 사업개발직 ');
  if (R_PRODUCT.test(t) || /서비스 ?기획|\bPO\b|\bPM\b/.test(t)) out.push('product');
  if (R_DATA.test(t) || /분석/.test(t)) out.push('data');
  if (R_DESIGN.test(t)) out.push('design');
  if (R_ENG.test(t.replace(/사업개발직/g, ''))) out.push('engineering');
  if (R_SALES.test(t)) out.push('sales');
  if (/사업개발직/.test(t) || R_BD.test(t)) out.push('bd');
  if (R_STRATEGY.test(t)) out.push('strategy');
  if (R_MARKETING.test(t)) out.push('marketing');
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

// 공개 채용 API(Greenhouse·Lever·Ashby)를 쓰는지 모르는 후보 회사.
// 수집할 때 세 곳을 차례로 확인해서 한국 근무 공고가 나오는 곳만 씁니다. 없는 곳은 조용히 건너뜁니다.
export const PROBE: { slug: string; company: string }[] = [
  { slug: 'hyperconnect', company: '하이퍼커넥트' },
  { slug: 'bucketplace', company: '오늘의집' },
  { slug: 'socar', company: '쏘카' },
  { slug: 'banksalad', company: '뱅크샐러드' },
  { slug: 'rebellions', company: '리벨리온' },
  { slug: 'devsisters', company: '데브시스터즈' },
  { slug: 'lunit', company: '루닛' },
  { slug: 'upstage', company: '업스테이지' },
  { slug: '42dot', company: '포티투닷' },
  { slug: 'liner', company: '라이너' },
  { slug: 'wrtn', company: '뤼튼' },
  { slug: 'scatterlab', company: '스캐터랩' },
  { slug: 'nota', company: '노타' },
  { slug: 'makinarocks', company: '마키나락스' },
  { slug: 'channelcorp', company: '채널코퍼레이션' },
  { slug: 'ably', company: '에이블리' },
  { slug: 'myrealtrip', company: '마이리얼트립' },
  { slug: 'yanolja', company: '야놀자' },
  { slug: 'musinsa', company: '무신사' },
  { slug: 'dunamu', company: '두나무' },
  { slug: 'riiid', company: '뤼이드' },
  { slug: 'class101', company: '클래스101' },
  { slug: 'spoonlabs', company: '스푼랩스' },
  { slug: 'flexteam', company: '플렉스' },
  { slug: 'agoda', company: '아고다' },
  { slug: 'vuno', company: '뷰노' },
  { slug: 'watcha', company: '왓챠' },
  { slug: 'zigbang', company: '직방' },
  { slug: 'anthropic', company: '앤트로픽' },
  { slug: 'xai', company: 'xAI' },
  // 서울에 조직이 있거나 있을 수 있는 글로벌 회사와 국내 스타트업(공개 API가 없으면 자동으로 건너뜀)
  { slug: 'stripe', company: 'Stripe' },
  { slug: 'databricks', company: 'Databricks' },
  { slug: 'datadog', company: 'Datadog' },
  { slug: 'cloudflare', company: 'Cloudflare' },
  { slug: 'mongodb', company: 'MongoDB' },
  { slug: 'snowflake', company: 'Snowflake' },
  { slug: 'figma', company: 'Figma' },
  { slug: 'notion', company: 'Notion' },
  { slug: 'airbnb', company: 'Airbnb' },
  { slug: 'coinbase', company: 'Coinbase' },
  { slug: 'okta', company: 'Okta' },
  { slug: 'elastic', company: 'Elastic' },
  { slug: 'twilio', company: 'Twilio' },
  { slug: 'gitlab', company: 'GitLab' },
  { slug: 'hashicorp', company: 'HashiCorp' },
  { slug: 'confluent', company: 'Confluent' },
  { slug: 'samsara', company: 'Samsara' },
  { slug: 'unity3d', company: 'Unity' },
  { slug: 'roblox', company: 'Roblox' },
  { slug: 'riotgames', company: '라이엇게임즈' },
  { slug: 'scaleai', company: 'Scale AI' },
  { slug: 'perplexity', company: 'Perplexity' },
  { slug: 'cohere', company: 'Cohere' },
  { slug: 'elevenlabs', company: 'ElevenLabs' },
  { slug: 'mistral', company: 'Mistral AI' },
  { slug: 'deel', company: 'Deel' },
  { slug: 'rippling', company: 'Rippling' },
  { slug: 'canva', company: 'Canva' },
  { slug: 'binance', company: 'Binance' },
  { slug: 'okx', company: 'OKX' },
  { slug: 'bytedance', company: 'ByteDance' },
  { slug: 'tiktok', company: 'TikTok' },
  { slug: 'duolingo', company: 'Duolingo' },
  { slug: 'discord', company: 'Discord' },
  { slug: 'reddit', company: 'Reddit' },
  { slug: 'pinterest', company: 'Pinterest' },
  { slug: 'lyft', company: 'Lyft' },
  { slug: 'doordash', company: 'DoorDash' },
  { slug: 'instacart', company: 'Instacart' },
  { slug: 'asana', company: 'Asana' },
  { slug: 'atlassian', company: 'Atlassian' },
  { slug: 'zendesk', company: 'Zendesk' },
  { slug: 'hubspot', company: 'HubSpot' },
  { slug: 'braze', company: 'Braze' },
  { slug: 'amplitude', company: 'Amplitude' },
  { slug: 'appsflyer', company: 'AppsFlyer' },
  { slug: 'thetradedesk', company: 'The Trade Desk' },
  { slug: 'criteo', company: 'Criteo' },
  { slug: 'snowplow', company: 'Snowplow' },
  { slug: 'vercel', company: 'Vercel' },
  { slug: 'supabase', company: 'Supabase' },
  { slug: 'retool', company: 'Retool' },
  { slug: 'airtable', company: 'Airtable' },
  { slug: 'zapier', company: 'Zapier' },
  { slug: 'nuro', company: 'Nuro' },
  { slug: 'waymo', company: 'Waymo' },
  { slug: 'rivian', company: 'Rivian' },
  { slug: 'lucidmotors', company: 'Lucid' },
  { slug: 'spacex', company: 'SpaceX' },
  { slug: 'anduril', company: 'Anduril' },
  { slug: 'palantir', company: 'Palantir' },
  { slug: 'anysphere', company: 'Cursor' },
  { slug: 'huggingface', company: 'Hugging Face' },
  { slug: 'runwayml', company: 'Runway' },
  { slug: 'nexon', company: '넥슨' },
  { slug: 'netmarble', company: '넷마블' },
  { slug: 'hybecorp', company: '하이브' },
  { slug: 'naverlabs', company: '네이버랩스' },
  { slug: 'linecorp', company: '라인' },
  { slug: 'mathpresso', company: '매스프레소' },
  { slug: 'qanda', company: '콴다' },
  { slug: 'dable', company: '데이블' },
  { slug: 'buzzvil', company: '버즈빌' },
  { slug: 'ab180', company: 'AB180' },
  { slug: 'hyperithm', company: '하이퍼리즘' },
  { slug: 'dsrv', company: 'DSRV' },
  { slug: 'lablup', company: '래블업' },
  { slug: 'friendliai', company: 'FriendliAI' },
  { slug: 'squeezebits', company: '스퀴즈비츠' },
  { slug: 'deepx', company: '딥엑스' },
  { slug: 'bearrobotics', company: '베어로보틱스' },
  { slug: 'doctornow', company: '닥터나우' },
];

// Ashby 공개 채용 API를 쓰는 회사 중 서울 근무 공고가 있는 곳
export const ASHBY_ORGS: { org: string; company: string }[] = [
  { org: 'twelve-labs', company: '트웰브랩스' },
  { org: 'airwallex', company: '에어월렉스' },
  { org: 'openai', company: 'OpenAI' },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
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

async function lever(slug: string, company: string): Promise<Job[]> {
  const data = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
  const out: Job[] = [];
  for (const j of Array.isArray(data) ? data : []) {
    if (!j?.id || typeof j?.text !== 'string' || typeof j?.hostedUrl !== 'string') continue;
    const locs = [j.categories?.location, ...(Array.isArray(j.categories?.allLocations) ? j.categories.allLocations : [])].filter(
      (x) => typeof x === 'string',
    );
    const kr = locs.find((x: string) => KOREA.test(x));
    if (!kr) continue;
    const role = roleOf(j.text);
    if (!role || !j.hostedUrl.startsWith('https://')) continue;
    out.push({
      id: `lever:${slug}:${j.id}`,
      source: 'lever',
      company,
      title: j.text.trim(),
      location: kr,
      employment: typeof j.categories?.commitment === 'string' ? j.categories.commitment : null,
      url: j.hostedUrl,
      snippet: typeof j.descriptionPlain === 'string' ? toText(j.descriptionPlain) : null,
      role,
    });
  }
  return out;
}

/** 후보 회사가 어느 채용 API를 쓰는지 모르면 세 곳을 차례로 봅니다. 404 는 '그 API를 안 씀'으로 보고 넘어갑니다. */
async function probe(slug: string, company: string): Promise<{ jobs: Job[]; via: string } | null> {
  const tries: [string, () => Promise<Job[]>][] = [
    ['greenhouse', () => greenhouse(slug, company)],
    ['lever', () => lever(slug, company)],
    ['ashby', () => ashby(slug, company)],
  ];
  let found: { jobs: Job[]; via: string } | null = null;
  for (const [via, fn] of tries) {
    try {
      const got = await fn();
      if (got.length) return { jobs: got, via };
      found ??= { jobs: got, via }; // 게시판은 있는데 한국 제품팀 공고가 없음: 다른 API도 마저 봅니다
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      if (!/^(404|400|403|410)\b/.test(m)) throw e;
    }
  }
  return found;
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
    else if (/마케팅|marketing/i.test(cat)) role = roleOf(title) ?? 'marketing';
    else if (/세일즈|사업 ?개발|sales/i.test(cat)) role = roleOf(title) ?? 'sales';
    else if (/전략|비즈니스|business/i.test(cat)) role = roleOf(title) ?? 'strategy';
    else role = roleOf(title);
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
  // 후보 회사는 4곳씩 나눠 동시에 확인합니다.
  const deadline = Date.now() + 200_000; // 함수 제한 시간(300초) 안에 끝내도록, 넘으면 남은 후보는 다음 수집 때 봅니다
  let skipped = 0;
  for (let i = 0; i < PROBE.length; i += 6) {
    if (Date.now() > deadline) {
      skipped = PROBE.length - i;
      break;
    }
    await Promise.all(
      PROBE.slice(i, i + 6).map(async ({ slug, company }) => {
        try {
          const r = await probe(slug, company);
          if (!r || !r.jobs.length) return; // 공고가 없으면 보고서에 넣지 않음
          jobs.push(...r.jobs);
          report[company] = `${r.jobs.length}건`;
          okPrefixes.push(`${r.via}:${slug}`);
        } catch (e) {
          report[company] = `실패: ${e instanceof Error ? e.message.slice(0, 60) : 'error'}`;
        }
      }),
    );
  }
  if (skipped) report['건너뜀'] = `후보 ${skipped}곳(시간 초과)`;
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
