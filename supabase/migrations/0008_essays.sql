-- Written questions solved on paper. The student sends a photo, the edge function "grade" has it marked, and only the
-- marks are kept here: the photo itself is never stored. The questions are the written parts of the full exams.
create view app.essays as
  select distinct on (id) id, subject, n, w from (
    select e.subject || ':' || left(md5(x.w -> 'q' ->> 0), 12) id, e.subject, (e.n * 100 + x.o)::int n, x.w
    from app.exams e, jsonb_array_elements(e.written) with ordinality x(w, o) where e.kind = 'full') y order by id, n;
create table app.essay_tries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles on delete cascade,
  essay_id text not null, subject text not null references app.subjects,
  at timestamptz not null default now(),
  state text not null default 'sent' check (state in ('sent', 'done', 'unread', 'failed')),   -- unread: the photo was not clear. failed: the service did not answer
  score numeric(3, 1) check (score between 0 and 10), result jsonb, paid smallint not null default 0
);
create index on app.essay_tries (user_id, at desc);
create index on app.essay_tries (user_id, essay_id);
alter table app.essay_tries enable row level security;
revoke all on app.essays, app.essay_tries from public, anon, authenticated;
alter table app.points drop constraint points_kind_check;
alter table app.points add constraint points_kind_check check (kind in ('card', 'mcq', 'game', 'exam', 'top', 'essay'));

-- photos left today. A photo that the service failed to mark is given back
create function app.essay_left(p_user uuid) returns int language sql stable security definer set search_path = '' as $$
  select greatest(0, 8 - count(*))::int from app.essay_tries where user_id = p_user and at >= app.day_start() and (state in ('done', 'unread') or state = 'sent' and at > now() - interval '3 minutes') $$;

create function public.essay_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object('left', app.essay_left(p.id), 'list', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'q', e.w -> 'q', 'db', e.w -> 'db', 'best', b.best, 'tries', coalesce(b.n, 0)) order by e.n), '[]')
    from app.essays e left join (select essay_id, max(score) best, count(*) n from app.essay_tries where user_id = p.id and state = 'done' group by 1) b on b.essay_id = e.id where e.subject = p_subject));
end $$;

-- the marked papers of one question. The model answer comes only after a paper was marked
create function public.essay_state(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); t jsonb; begin
  select jsonb_agg(jsonb_build_object('id', id, 'at', at, 'score', score, 'result', result, 'paid', paid) order by at desc) into t from app.essay_tries where user_id = p.id and essay_id = p_id and state = 'done';
  return jsonb_build_object('left', app.essay_left(p.id), 'tries', coalesce(t, '[]'), 'model', case when t is not null then (select w - 'q' - 'db' from app.essays where id = p_id) end);
end $$;

-- the two below are for the edge function only: they carry the model answer in and the marks out
create function public.essay_begin(p_user uuid, p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare e record; t uuid; begin
  perform 1 from app.profiles where id = p_user for update;
  if not found then return jsonb_build_object('error', 'no_profile'); end if;
  select * into e from app.essays where id = p_id;
  if e.id is null then return jsonb_build_object('error', 'bad'); end if;
  if exists (select 1 from app.exam_tries where user_id = p_user and done_at is null and ends_at > now()) then return jsonb_build_object('error', 'exam_open'); end if;
  if exists (select 1 from app.essay_tries where user_id = p_user and state = 'sent' and at > now() - interval '90 seconds') then return jsonb_build_object('error', 'essay_wait'); end if;
  if app.essay_left(p_user) = 0 then return jsonb_build_object('error', 'essay_limit'); end if;
  -- failed calls cost nothing to the student, but nobody may repeat them without end
  if (select count(*) from app.essay_tries where user_id = p_user and at > now() - interval '1 day') >= 30 then return jsonb_build_object('error', 'essay_limit'); end if;
  insert into app.essay_tries (user_id, essay_id, subject) values (p_user, e.id, e.subject) returning id into t;
  return jsonb_build_object('try', t, 'w', e.w, 'tables', case when e.w ? 'db' then (select extra -> 'tables' -> (e.w ->> 'db') from app.subjects where key = e.subject) end);
end $$;

create function public.essay_end(p_try uuid, p_state text, p_score numeric, p_result jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare t app.essay_tries; v int := 0; begin
  if p_state not in ('done', 'unread', 'failed') then raise exception 'bad_state'; end if;
  perform 1 from app.profiles where id = (select user_id from app.essay_tries where id = p_try) for update;
  select * into t from app.essay_tries where id = p_try and state = 'sent';
  if t.id is null then return; end if;
  -- 2 points for each mark, for the first marked paper of a question and from 5 of 10. Nothing when the student has
  -- already seen the model answer at the end of the exam that holds this question
  if p_state = 'done' and p_score >= 5 and not exists (select 1 from app.essay_tries where user_id = t.user_id and essay_id = t.essay_id and state = 'done')
    and not exists (select 1 from app.essays s join app.exams e on e.subject = s.subject and e.kind = 'full' and e.n = s.n / 100 join app.exam_tries x on x.exam_id = e.id where s.id = t.essay_id and x.user_id = t.user_id and x.done_at is not null) then
    v := round(p_score * 2); perform app.pay(t.user_id, 'essay', t.essay_id, v);
  end if;
  update app.essay_tries set state = p_state, score = case when p_state = 'done' then p_score end, result = case when p_state = 'done' then p_result end, paid = v where id = t.id;
end $$;

-- the page name for "who is here", and the backup copy
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.touch(text, boolean, text, text, int)'::regprocedure);
  b := replace(a, '''exam'', ''board''', '''exam'', ''essay'', ''board'''); if a = b then raise exception 'touch'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''exam_tries'',', '''essay_tries'', (select jsonb_agg(to_jsonb(x)) from app.essay_tries x), ''exam_tries'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.essay_list(text), public.essay_state(text), public.essay_begin(uuid, text), public.essay_end(uuid, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.essay_list(text), public.essay_state(text) to authenticated;
grant execute on function public.essay_begin(uuid, text), public.essay_end(uuid, text, numeric, jsonb) to service_role;
