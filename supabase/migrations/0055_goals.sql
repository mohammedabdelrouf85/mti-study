-- "توقّع درجتك" and "جبت كام؟". A student writes the grade they want in a subject (out of 100) and the page says what is left to study.
-- After the results come out, which the admin switches on per subject, they are asked what they got. Both numbers are seen by the student and the admin only.
alter table app.finals add column results_at timestamptz;   -- null: "what did you get?" is off for the subject
create table app.grades (
  user_id uuid not null references app.profiles (id) on delete cascade, subject text not null references app.finals (subject),
  want smallint check (want between 50 and 100), got smallint check (got between 0 and 100), declined boolean not null default false,
  want_at timestamptz, got_at timestamptz,
  primary key (user_id, subject));
alter table app.grades enable row level security;
revoke all on app.grades from public, anon, authenticated;

-- the student's own, one entry for every final
create function public.goals() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (select coalesce(jsonb_object_agg(f.subject, jsonb_build_object('want', g.want, 'got', g.got, 'declined', coalesce(g.declined, false),
      'ended', now() >= f.ends, 'open', f.results_at is not null)), '{}')
    from app.finals f left join app.grades g on g.subject = f.subject and g.user_id = p.id);
end $$;

-- the wanted grade is fixed once the exam is over. Null takes it away
create function public.set_goal(p_subject text, p_want int) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if (p_want is not null and p_want not between 50 and 100) or not exists (select 1 from app.finals where subject = p_subject and now() < ends) then raise exception 'bad_grade'; end if;
  insert into app.grades (user_id, subject, want, want_at) values (p.id, p_subject, p_want, now())
    on conflict (user_id, subject) do update set want = excluded.want, want_at = now();
end $$;

-- only after the admin switched the subject on. Null: "I would rather not say", which never removes a number already given
create function public.set_grade(p_subject text, p_got int) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if (p_got is not null and p_got not between 0 and 100) or not exists (select 1 from app.finals where subject = p_subject and results_at is not null) then raise exception 'bad_grade'; end if;
  insert into app.grades as g (user_id, subject, got, declined, got_at) values (p.id, p_subject, p_got, p_got is null, now())
    on conflict (user_id, subject) do update set got = coalesce(excluded.got, g.got), declined = excluded.got is null and g.got is null, got_at = now();
end $$;

-- the subject to ask this student about now, or null: results switched on, not answered, and the major's own exam (as in exam_ask)
create function public.result_ask() returns text language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); m text; begin
  m := coalesce(p.major, case when exists (select 1 from app.study where user_id = p.id and subject = 'audit' and secs > 0) then 'acc' else 'mis' end);
  return (select f.subject from app.finals f where f.major = m and f.results_at is not null and p.created_at < f.ends
    and not exists (select 1 from app.grades g where g.user_id = p.id and g.subject = f.subject and (g.got is not null or g.declined)) order by f.results_at desc limit 1);
end $$;

create function public.admin_results() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select jsonb_agg(jsonb_build_object('s', f.subject, 'ended', now() >= f.ends, 'open', f.results_at is not null, 'declined', a.declined, 'who', a.who) order by f.ends, f.subject)
    from app.finals f cross join lateral (
      select count(*) filter (where g.declined) declined,
        coalesce(jsonb_agg(jsonb_build_object('u', w.username, 'want', g.want, 'got', g.got) order by g.got desc nulls last, g.want desc nulls last, w.username)
          filter (where g.want is not null or g.got is not null), '[]') who
      from app.grades g join app.profiles w on w.id = g.user_id and w.role = 'student' where g.subject = f.subject) a);
end $$;

create function public.admin_results_open(p_subject text, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  update app.finals set results_at = case when p_on then coalesce(results_at, now()) end where subject = p_subject and (not p_on or now() >= ends);
  if not found then raise exception 'exam_not_over'; end if;
end $$;

-- readiness also says, per topic, its weight (w), the correct answers it has (c) and how many it is measured against (d), so the page can tell what is left
do $$ declare a text := pg_get_functiondef('public.readiness()'::regprocedure); b text; begin
  b := replace(a, '''left'', greatest(ceil(need - cn), 0)', '''left'', greatest(ceil(need - cn), 0), ''w'', share, ''c'', cok, ''d'', greatest(need, cn)'); if a = b then raise exception 'readiness'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure); b := replace(a, '''study'',', '''grades'', (select jsonb_agg(to_jsonb(x)) from app.grades x), ''finals'', (select jsonb_agg(to_jsonb(x)) from app.finals x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on function public.goals(), public.set_goal(text, int), public.set_grade(text, int), public.result_ask(), public.admin_results(), public.admin_results_open(text, boolean) from public, anon, authenticated;
grant execute on function public.goals(), public.set_goal(text, int), public.set_grade(text, int), public.result_ask(), public.admin_results(), public.admin_results_open(text, boolean) to authenticated;
