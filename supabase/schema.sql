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
