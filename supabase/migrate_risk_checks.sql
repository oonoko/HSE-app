-- Critical risk checklists (filled by drivers at the start of a shift).
-- The checklist text itself lives in the database, not in this repository.
create table if not exists public.risk_checklists (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 2 and 200),
  motto       text,
  notices     jsonb not null default '[]'::jsonb check (jsonb_typeof(notices) = 'array'),
  sections    jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  version     integer not null default 1,
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.risk_checks (
  id                uuid primary key default gen_random_uuid(),
  checklist_id      uuid not null references public.risk_checklists(id),
  checklist_version integer not null,
  user_id           uuid references public.users(id) on delete set null,
  shift_number      smallint,
  check_date        date not null,
  job               text not null check (char_length(job) between 2 and 200),
  location          text not null check (char_length(location) between 2 and 200),
  pit_area          text not null default '',
  unplanned         boolean not null default false,
  answers           jsonb not null check (jsonb_typeof(answers) = 'array'),
  issues            jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array'),
  issue_count       integer not null default 0,
  status            text not null default 'ok' check (status in ('ok', 'open', 'resolved')),
  admin_note        text,
  handled_by        uuid references public.users(id) on delete set null,
  handled_at        timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists idx_risk_checks_date on public.risk_checks(checklist_id, check_date desc);
create index if not exists idx_risk_checks_user on public.risk_checks(user_id, check_date desc);

alter table public.risk_checklists enable row level security;
alter table public.risk_checks enable row level security;
