-- Two small optional opinions, read by the admin only: a face on a question (3 ممتاز, 2 متوسط, 1 لا بأس به),
-- and a short survey when a student finishes a subject's study plan (3 جيد, 2 متوسط, 1 ضعيف, 0 left empty).
create table app.q_moods (
  user_id uuid not null references app.profiles on delete cascade,
  q_id text not null,                  -- a practice question or one of the top exams
  mood smallint not null check (mood between 1 and 3),
  at timestamptz not null default now(),
  primary key (user_id, q_id)
);
create index on app.q_moods (q_id);
create table app.plan_surveys (          -- one for each student and subject
  user_id uuid not null references app.profiles on delete cascade,
  subject text not null references app.subjects on delete cascade,
  questions smallint not null default 0 check (questions between 0 and 3),
  explain smallint not null default 0 check (explain between 0 and 3),
  plan smallint not null default 0 check (plan between 0 and 3),
  note text check (char_length(note) <= 500),
  at timestamptz not null default now(),
  primary key (user_id, subject)
);
alter table app.q_moods enable row level security; alter table app.plan_surveys enable row level security;
revoke all on app.q_moods, app.plan_surveys from public, anon, authenticated;

-- what this student chose before, as {question: mood}
create function public.my_moods() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (select coalesce(jsonb_object_agg(q_id, mood), '{}') from app.q_moods where user_id = p.id);
end $$;

-- 0 takes the choice back
create function public.mood_send(p_q text, p_mood int) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_mood is null or p_mood not between 0 and 3 or not exists (select 1 from app.any_question where id = p_q) then raise exception 'bad_mood'; end if;
  if p_mood = 0 then delete from app.q_moods where user_id = p.id and q_id = p_q; return; end if;
  insert into app.q_moods (user_id, q_id, mood) values (p.id, p_q, p_mood) on conflict (user_id, q_id) do update set mood = excluded.mood, at = now();
end $$;

-- whether this student has not answered the survey of this subject yet
create function public.survey_due(p_subject text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return not exists (select 1 from app.plan_surveys where user_id = p.id and subject = p_subject);
end $$;

create function public.survey_send(p_subject text, p_questions int, p_explain int, p_plan int, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); n text := nullif(left(btrim(coalesce(p_note, ''), E' \n\r\t'), 500), ''); q int := coalesce(p_questions, 0); e int := coalesce(p_explain, 0); l int := coalesce(p_plan, 0); begin
  if not exists (select 1 from app.subjects where key = p_subject) or q not between 0 and 3 or e not between 0 and 3 or l not between 0 and 3 or (q + e + l = 0 and n is null) then raise exception 'bad_survey'; end if;
  insert into app.plan_surveys (user_id, subject, questions, explain, plan, note) values (p.id, p_subject, q, e, l, n)
    on conflict (user_id, subject) do update set questions = excluded.questions, explain = excluded.explain, plan = excluded.plan, note = excluded.note, at = now();
end $$;

-- the analysis page: the surveys and the rated questions of a subject (or of all). Admins' own only when ticked
create function public.admin_opinions(p_subject text, p_admins boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with s as (select x.*, u.username from app.plan_surveys x join app.profiles u on u.id = x.user_id
        where (p_admins or u.role <> 'admin') and (p_subject is null or x.subject = p_subject)),
    aq as (select id, subject, topic, data from app.questions union all select id, subject, topic, data from app.top_questions),
    m as (select x.user_id, x.mood, x.at, q.id, q.subject, q.topic, q.data from app.q_moods x join app.profiles u on u.id = x.user_id join aq q on q.id = x.q_id
        where (p_admins or u.role <> 'admin') and (p_subject is null or q.subject = p_subject)),
    t as (select id, count(*) n, count(*) filter (where mood = 3) great, count(*) filter (where mood = 2) mid, count(*) filter (where mood = 1) low, max(at) last from m group by id order by 5 desc, 4 desc, 2 desc, 6 desc limit 100)
    select jsonb_build_object(
      'survey', jsonb_build_object('n', (select count(*) from s),
        'questions', (select jsonb_build_array(count(*) filter (where questions = 3), count(*) filter (where questions = 2), count(*) filter (where questions = 1)) from s),
        'explain', (select jsonb_build_array(count(*) filter (where explain = 3), count(*) filter (where explain = 2), count(*) filter (where explain = 1)) from s),
        'plan', (select jsonb_build_array(count(*) filter (where plan = 3), count(*) filter (where plan = 2), count(*) filter (where plan = 1)) from s),
        'list', coalesce((select jsonb_agg(jsonb_build_object('u', y.username, 's', y.subject, 'questions', y.questions, 'explain', y.explain, 'plan', y.plan, 'note', y.note, 'at', y.at) order by y.at desc)
          from (select * from s order by at desc limit 200) y), '[]')),
      'moods', jsonb_build_object('users', (select count(distinct user_id) from m), 'n', (select count(*) from m),
        'all', (select jsonb_build_array(count(*) filter (where mood = 3), count(*) filter (where mood = 2), count(*) filter (where mood = 1)) from m),
        'list', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 's', q.subject, 'topic', b.extra -> 'topics' ->> q.topic, 'tf', q.data ? 'tf', 'q', q.data ->> 'q', 'code', q.data ->> 'code', 'great', t.great, 'mid', t.mid, 'low', t.low) order by t.low desc, t.mid desc, t.n desc, t.last desc)
          from t join aq q on q.id = t.id join app.subjects b on b.key = q.subject), '[]'))));
end $$;

-- the backup takes them too
do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''q_moods'', (select jsonb_agg(to_jsonb(x)) from app.q_moods x), ''plan_surveys'', (select jsonb_agg(to_jsonb(x)) from app.plan_surveys x), ''study'',');
  if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on function public.my_moods(), public.mood_send(text, int), public.survey_due(text), public.survey_send(text, int, int, int, text), public.admin_opinions(text, boolean) from public, anon, authenticated;
grant execute on function public.my_moods(), public.mood_send(text, int), public.survey_due(text), public.survey_send(text, int, int, int, text), public.admin_opinions(text, boolean) to authenticated;
