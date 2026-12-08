# 제임스

이력서 대신 대화로 커리어 프로필을 정리해 주는 AI 커리어 에이전트 (Jack & Jill 의 Jack 한국 버전 프로토타입).
범위는 인테이크 인터뷰와 프로필 정리까지입니다.

- `/` 대화 화면. 시작 전에 저장 동의 여부를 고릅니다.
- `/admin` 운영자 화면. 운영자 키를 넣으면 저장된 대화를 보고 JSON, CSV 로 내려받습니다.
- `/privacy` 개인정보 처리 안내 (초안).

스택: Next.js(App Router) · Claude API · Supabase(Postgres)

## 로컬에서 실행

```bash
npm install
cp .env.example .env.local   # ANTHROPIC_API_KEY 만 넣어도 대화는 동작합니다 (저장 없음)
npm run dev
```

## 배포 순서

1. **Claude API 키**: console.anthropic.com 에서 키를 만들고 월 사용 한도를 걸어 둡니다.
2. **Supabase**: 새 프로젝트를 만들고 SQL Editor 에서 `supabase/schema.sql` 을 실행합니다.
   Project Settings 에서 URL 과 service_role 키를 확인합니다. service_role 키는 서버 환경 변수에만 넣습니다.
3. **Vercel**: 이 저장소를 가져온 뒤 환경 변수를 넣고 배포합니다.

| 환경 변수 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | 필수 |
| `CLAUDE_MODEL` | 기본 `claude-haiku-5-5`. 품질 비교 시 `claude-sonnet-5-5` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | 없으면 저장 없이 대화만 동작 |
| `ADMIN_KEY` | `/admin` 에서 입력하는 키. 12자 이상 무작위 값 |
| `DAILY_REQUEST_CAP` | 하루 대화 요청 상한. 기본 5000 |

4. **공개 전**: `lib/site.ts` 의 운영자 이름, 문의처, 보유 기간을 채우고 `/privacy` 문구를 검토받습니다.

## 데이터

`sessions` 테이블에 저장에 동의한 대화만 한 행씩 쌓입니다.

- `msgs`: 대화 전문 `[{role, content, at}]`
- `profile`: 제임스가 정리한 프로필 전체
- `facts` 와 `job`, `years`, `company_type`, `target_role`, `confidential` 열: 분석용 구조화 값
- `turns`, `done`, `covered`: 인터뷰가 어디까지 진행됐는지
- `model`: 그 대화에 쓴 모델 (모델별 품질 비교용)

이름, 연락처, IP 는 저장하지 않습니다. 사용자는 화면의 "내 기록 삭제"로 자기 기록을 지울 수 있습니다
(세션 id 와 그 브라우저에만 있는 토큰이 모두 맞아야 삭제됩니다).

## 비용 보호

- IP 당 분당 20회 (인스턴스 메모리 기준이라 보조 수단)
- 하루 전체 요청 상한 `DAILY_REQUEST_CAP` (Supabase 가 연결된 경우에만 동작)
- 메시지당 4,000자, 대화당 80개 메시지

로그인이 없는 공개 서비스이므로, API 키의 월 한도를 따로 걸어 두는 것이 가장 확실한 안전장치입니다.

## 프롬프트

`lib/prompt.ts` 의 `SYSTEM` 이 제임스의 인터뷰 방식과 출력 형식을 정합니다.

## 공고 수집과 추천

- `supabase/schema.sql` 의 "2차" 부분을 SQL Editor 에서 실행해 `jobs`, `job_clicks` 테이블과 `sessions.recs` 열을 만듭니다.
- `/admin` 의 "공고 지금 수집하기"로 바로 수집하거나, 환경 변수 `CRON_SECRET` 을 넣으면 매일 06:00(KST)에 자동 수집합니다 (`vercel.json`).
- 수집 대상은 `lib/collect.ts` 에 있습니다. 회사가 공개한 공고 목록만 읽고, 채용 플랫폼(LinkedIn 등)은 수집하지 않습니다.
- 화면에는 회사·제목·근무지·원문 링크와 제임스가 쓴 추천 이유만 보여 줍니다. 공고 본문은 추천 판단에만 쓰고 그대로 노출하지 않습니다.
- 추천 공고 클릭은 `/api/go` 를 거쳐 `job_clicks` 에 기록됩니다.
