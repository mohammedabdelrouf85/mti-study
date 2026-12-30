-- "Done" on the explanation films and on the parts of the explanation (asked by Raouf, 2026-12-30).
-- Films: done once for a problem, whichever of its versions was watched. 5 points, once, and only when it was really watched: the page says how much was played,
-- and here enough time has to pass since it was started and since the last film that paid. Pressing without watching still marks it, without points.
-- Explanation: where the student stopped in each part and which parts are done, so it goes on from any device. No points.
create table app.film_marks (
  user_id uuid not null references app.profiles on delete cascade,
  film_id text not null,
  started_at timestamptz not null default now(),
  done_at timestamptz,
  paid_at timestamptz,
  primary key (user_id, film_id)
);
create table app.lesson_marks (
  user_id uuid not null references app.profiles on delete cascade,
  lesson_id text not null references app.lessons on delete cascade,
  at smallint not null, max smallint not null, done boolean not null default false,
  t bigint not null default 0,             -- when the student was there, by the clock of the device (ms). The later one wins
  primary key (user_id, lesson_id)
);
alter table app.film_marks enable row level security; alter table app.lesson_marks enable row level security;
revoke all on app.film_marks, app.lesson_marks from public, anon, authenticated;

do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'points_kind_check' and conrelid = 'app.points'::regclass;
  if d is null or position('ARRAY[' in d) = 0 then raise exception 'points_kind_check'; end if;
  alter table app.points drop constraint points_kind_check;
  execute 'alter table app.points add constraint points_kind_check ' || replace(d, 'ARRAY[', 'ARRAY[''film''::text, ');
end $$;

-- two films of one problem: the same rule as road() in src/chapters.js
create function app.film_twins(p_id text) returns setof text language sql stable security definer set search_path = '' as $$
  select b.id from media.films a join media.films b on b.subject = a.subject and (b.id = a.id or b.essays && a.essays
    or a.essays = '{}' and b.essays = '{}' and (starts_with(a.id, b.id) or starts_with(b.id, a.id))) where a.id = p_id $$;
revoke all on function app.film_twins(text) from public, anon, authenticated;

create or replace function public.film_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if not app.may_read_lessons(p_subject) then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'secs', f.secs, 'path', f.path, 'essays', f.essays, 'done', coalesce(m.done, false), 'paid', coalesce(m.paid, false)) order by f.ord, f.id), '[]')
    from media.films f left join lateral (select bool_or(x.done_at is not null) done, bool_or(x.paid_at is not null) paid from app.film_marks x where x.user_id = p.id and x.film_id in (select app.film_twins(f.id))) m on true
    where f.subject = p_subject);
end $$;

create function public.film_start(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); s text; begin
  select subject into s from media.films where id = p_id;
  if s is null or not app.may_read_lessons(s) then raise exception 'no_film'; end if;
  insert into app.film_marks (user_id, film_id) values (p.id, p_id) on conflict do nothing;
end $$;

create function public.film_done(p_id text, p_watched boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); f media.films; m app.film_marks; pays boolean; v int := 5; begin
  select * into f from media.films where id = p_id;
  if f.id is null or not app.may_read_lessons(f.subject) then raise exception 'no_film'; end if;
  perform 1 from app.profiles where id = p.id for update;   -- two presses at once are one
  insert into app.film_marks (user_id, film_id) values (p.id, p_id) on conflict do nothing;
  select * into m from app.film_marks where user_id = p.id and film_id = p_id;
  -- 80% of it at double speed takes 0.4 of its length
  pays := p_watched and not exists (select 1 from app.film_marks x where x.user_id = p.id and x.paid_at is not null and x.film_id in (select app.film_twins(p_id)))
    and greatest(m.started_at, (select max(paid_at) from app.film_marks where user_id = p.id)) <= now() - make_interval(secs => f.secs * .35);
  update app.film_marks set done_at = coalesce(done_at, now()), paid_at = case when pays then now() else paid_at end where user_id = p.id and film_id = p_id;
  if pays then perform app.pay(p.id, 'film', f.subject || ':' || p_id, v); end if;
  return jsonb_build_object('got', case when pays then v else 0 end, 'paid', exists (select 1 from app.film_marks x where x.user_id = p.id and x.paid_at is not null and x.film_id in (select app.film_twins(p_id))));
end $$;

-- p_marks: {lesson: [at, max, done, t]}
create function public.lesson_sync(p_subject text, p_marks jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if not app.may_read_lessons(p_subject) then raise exception 'no_lesson'; end if;
  if jsonb_typeof(p_marks) is distinct from 'object' or octet_length(p_marks::text) > 20000 then raise exception 'bad_marks'; end if;
  insert into app.lesson_marks as o (user_id, lesson_id, at, max, done, t)
    select p.id, l.id, least(greatest((k.v ->> 0)::int, 0), n.n), least(greatest((k.v ->> 1)::int, 0), n.n), coalesce((k.v ->> 2)::boolean, false), least(greatest((k.v ->> 3)::bigint, 0), (extract(epoch from now()) * 1000)::bigint)
    from jsonb_each(p_marks) k(id, v) join app.lessons l on l.id = k.id and l.subject = p_subject cross join lateral (select jsonb_array_length(l.data -> 'pages') n) n
    on conflict (user_id, lesson_id) do update set max = greatest(o.max, excluded.max), at = case when excluded.t >= o.t then excluded.at else o.at end, done = case when excluded.t >= o.t then excluded.done else o.done end, t = greatest(o.t, excluded.t);
end $$;
revoke all on function public.film_start(text), public.film_done(text, boolean), public.lesson_sync(text, jsonb) from public, anon, authenticated;
grant execute on function public.film_start(text), public.film_done(text, boolean), public.lesson_sync(text, jsonb) to authenticated;

-- functions that are already there. Each change must find its place, or nothing is applied
do $$ declare r text[]; a text; b text; begin
  for r in select array[x.f::text, x.p, x.q] from (values
    ('public.subject_state(text)'::regprocedure, $r$return jsonb_build_object('version',$r$, $r$return jsonb_build_object('seen', (select coalesce(jsonb_object_agg(m.lesson_id, jsonb_build_array(m.at, m.max, m.done, m.t)), '{}') from app.lesson_marks m join app.lessons l on l.id = m.lesson_id where m.user_id = p.id and l.subject = p_subject), 'version',$r$),
    ('app.points_in(uuid, timestamptz, timestamptz)'::regprocedure, $r$where p.kind = 'essay' and s.key$r$, $r$where p.kind in ('essay', 'film') and s.key$r$),
    ('app.dump()'::regprocedure, $r$'profiles', ($r$, $r$'film_marks', (select jsonb_agg(to_jsonb(x)) from app.film_marks x), 'lesson_marks', (select jsonb_agg(to_jsonb(x)) from app.lesson_marks x), 'profiles', ($r$)) x(f, p, q)
    union all select array[p.oid::regprocedure::text, $r$when p.kind = 'essay' then split_part$r$, $r$when p.kind in ('essay', 'film') then split_part$r$] from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_totals' and p.prosrc like '%split_part(p.ref%' loop
    a := pg_get_functiondef(r[1]::regprocedure); b := replace(a, r[2], r[3]); if a = b then raise exception 'not found in %', r[1]; end if; execute b;
  end loop; end $$;
