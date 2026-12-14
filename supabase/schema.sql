-- 제임스: 저장에 동의한 사람의 인터뷰 기록
create table if not exists public.sessions (
  id            uuid primary key,
  token_hash    text not null,            -- 본인 삭제용 토큰의 해시
  consent_at    timestamptz,
  started_at    timestamptz,
  updated_at    timestamptz not null default now(),
  turns         int not null default 0,   -- 사용자가 말한 횟수
  done          boolean not null default false,
  covered       text[] not null default '{}',
  -- 자주 조회하는 구조화 값 (전체는 facts 에 있음)
  job           text,
  years         numeric,
  company_type  text,
  target_role   text,
  confidential  boolean,
  facts         jsonb not null default '{}',
  profile       jsonb not null default '{}',
  msgs          jsonb not null default '[]',  -- [{role, content, at}]
  model         text
);
create index if not exists sessions_updated_idx on public.sessions (updated_at desc);

-- 하루 요청 수 (비용 보호용, 개인 정보 없음)
create table if not exists public.usage_daily (
  day       date primary key,
  requests  int not null default 0
);

create or replace function public.bump_usage() returns int
language sql as $$
  insert into public.usage_daily (day, requests) values ((now() at time zone 'Asia/Seoul')::date, 1)
  on conflict (day) do update set requests = public.usage_daily.requests + 1
  returning requests;
$$;

-- 서버(service role)만 읽고 쓰도록 RLS 를 켜고 정책은 만들지 않음
alter table public.sessions enable row level security;
alter table public.usage_daily enable row level security;
revoke all on function public.bump_usage() from anon, authenticated;

-- ===== 2차: 공고 수집과 추천 =====
-- 회사 채용 페이지에서 모은 공고. 화면에는 제목·회사·근무지·링크만 보여 주고, snippet 은 추천 판단에만 씁니다.
create table if not exists public.jobs (
  id          text primary key,            -- source:board:공고번호
  source      text not null,               -- greenhouse | kakao
  company     text not null,
  title       text not null,
  location    text,
  employment  text,
  url         text not null,
  snippet     text,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  active      boolean not null default true
);
create index if not exists jobs_active_idx on public.jobs (active, last_seen desc);

-- 추천 공고 클릭 기록 (검증 지표)
create table if not exists public.job_clicks (
  id      bigint generated always as identity primary key,
  job_id  text not null,
  sid     uuid,
  at      timestamptz not null default now()
);

alter table public.sessions add column if not exists recs jsonb;
alter table public.jobs enable row level security;
alter table public.job_clicks enable row level security;

-- ===== 3차: 직군 태그 (product | data | design | engineering) =====
alter table public.jobs add column if not exists role text;
create index if not exists jobs_role_idx on public.jobs (role) where active;

-- ===== 4차: 추천 피드백 (피하고 싶은 것 데이터) =====
create table if not exists public.rec_feedback (
  id       bigint generated always as identity primary key,
  sid      uuid not null,
  job_id   text not null,
  company  text,
  title    text,
  verdict  text not null,              -- like | dislike
  reason   text,                       -- 싫은 이유(선택지 또는 직접 입력)
  at       timestamptz not null default now()
);
create index if not exists rec_feedback_sid_idx on public.rec_feedback (sid);
alter table public.rec_feedback enable row level security;
grant all on public.rec_feedback to service_role;

-- ===== 5차: 익명 이용 기록 (퍼널, 유입 경로, "몰랐던 공고" 응답) =====
create table if not exists public.events (
  id     bigint generated always as identity primary key,
  name   text not null,          -- start | answer | recs | novel
  sid    uuid not null,
  ref    text,                   -- ?ref= 로 들어온 유입 표시
  value  text,
  at     timestamptz not null default now()
);
create index if not exists events_name_idx on public.events (name, at desc);
alter table public.events enable row level security;
grant all on public.events to service_role;
grant all on all sequences in schema public to service_role;
