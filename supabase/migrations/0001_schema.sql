-- Everything lives in schema "app", which the API does not expose.
-- The browser can only call the functions in 0002_api.sql.
create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

create table app.subjects (
  key text primary key,
  extra jsonb not null default '{}',     -- example tables that some questions refer to
  version int not null default 1         -- raise it when the content changes
);
create table app.cards (
  id text primary key,
  subject text not null references app.subjects,
  ord int not null,
  imp smallint not null check (imp between 1 and 3),
  topic text not null,
  data jsonb not null
);
create index on app.cards (subject, ord);
create table app.questions (
  id text primary key,
  subject text not null references app.subjects,
  ord int not null,
  imp smallint not null check (imp between 1 and 3),
  topic text not null,
  data jsonb not null,                   -- what the student may see before answering
  ans smallint not null check (ans between 0 and 3),
  why text not null default ''
);
create index on app.questions (subject, ord);
create table app.card_links (            -- which questions check a card
  card_id text not null references app.cards on delete cascade,
  q_id text not null references app.questions on delete cascade,
  rank smallint not null,
  primary key (card_id, q_id)
);
create index on app.card_links (q_id);

create table app.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  phone text not null check (phone ~ '^01[0125][0-9]{8}$'),
  avatar text check (avatar is null or avatar like id::text || '/%'),
  role text not null default 'student' check (role in ('student', 'admin')),
  device text not null default '' check (device in ('', 'phone', 'laptop')),
  doing text not null default '',
  total int not null default 0,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index on app.profiles (last_seen desc);
create index on app.profiles (total desc);

create table app.card_states (
  user_id uuid not null references app.profiles on delete cascade,
  card_id text not null references app.cards on delete cascade,
  known boolean not null,
  paid smallint not null default 0,      -- points already confirmed for this card
  waiting boolean not null default true, -- rated, still waiting for its quiz
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);
create index on app.card_states (card_id);
create index on app.card_states (user_id) where waiting;

create table app.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles on delete cascade,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create unique index one_open_quiz on app.quizzes (user_id) where done_at is null;
create index on app.quizzes (user_id);
create table app.quiz_items (
  quiz_id uuid not null references app.quizzes on delete cascade,
  pos smallint not null,
  q_id text not null references app.questions on delete cascade,
  card_id text not null references app.cards on delete cascade,
  cover_id text references app.cards on delete cascade,
  choice smallint,
  ok boolean,
  pts smallint not null default 0,
  primary key (quiz_id, pos)
);
create index on app.quiz_items (q_id);
create index on app.quiz_items (card_id);
create index on app.quiz_items (cover_id);

create table app.attempts (
  user_id uuid not null references app.profiles on delete cascade,
  q_id text not null references app.questions on delete cascade,
  first_ok boolean not null,
  last_ok boolean not null,
  tries int not null default 1,
  at timestamptz not null default now(),
  primary key (user_id, q_id)
);
create index on app.attempts (q_id);

create table app.points (
  id bigint generated always as identity primary key,
  user_id uuid not null references app.profiles on delete cascade,
  kind text not null check (kind in ('card', 'mcq')),
  ref text not null,
  pts smallint not null check (pts > 0),
  at timestamptz not null default now(),
  unique (user_id, kind, ref, pts, at)
);
create index on app.points (at, user_id) include (pts);
create index on app.points (user_id, at);

create table app.events (                -- logins and logouts, for the admin page
  id bigint generated always as identity primary key,
  user_id uuid not null references app.profiles on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  device text not null default '',
  at timestamptz not null default now()
);
create index on app.events (user_id, kind, at desc);
create table app.deletions (username text not null, at timestamptz not null default now());
create table app.signup_tries (ip_hash text not null, at timestamptz not null default now());
create index on app.signup_tries (ip_hash, at);
create table app.snapshots (day date primary key, data jsonb not null);

-- second lock: even if the schema is exposed one day, nothing can be read
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t);
  end loop;
end $$;
revoke all on all tables in schema app from public, anon, authenticated;
alter default privileges in schema app revoke all on tables from public, anon, authenticated;
