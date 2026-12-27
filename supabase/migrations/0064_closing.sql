-- The closing page: after the student's last final, what they did on the site in real numbers. Each student reads their own only,
-- and it opens by itself. An admin can open it at any time, with their own numbers, to see how it looks.
alter table app.profiles add column closing_seen boolean not null default false;   -- the popup that announces it opens once, on one device

-- When the last final of a major ends. Accounting has one subject on the site (Audit), but its students still have exams after it:
-- the last one of the third year in the faculty's timetable is ACC_303, Tuesday 12 January 10:00 to 12:00.
create function app.closing_at(p_major text) returns timestamptz language sql stable security definer set search_path = '' as $$
  select greatest((select max(ends) from app.finals where major = p_major), case when p_major = 'acc' then timestamptz '2027-01-12 12:00+02' end) $$;

-- The same guess as exam_ask for a student with no chosen major
create function app.closing_open(p app.profiles) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(now() >= app.closing_at(coalesce(p.major, case when exists (select 1 from app.study where user_id = p.id and subject = 'audit' and secs > 0) then 'acc' else 'mis' end)), false) $$;

-- 'new': tell them about it now. 'open': they were told, the home page keeps a card for a month. Null: not yet, over, or nothing to show
create function public.closing_ask() returns text language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if not app.closing_open(p) or now() > (select max(app.closing_at(m)) from unnest(array['mis', 'acc']) m) + interval '30 days'
    or not (coalesce((select sum(secs) from app.study where user_id = p.id), 0) >= 60 or exists (select 1 from app.attempts where user_id = p.id and last_ok)) then return null; end if;
  return case when p.closing_seen then 'open' else 'new' end;
end $$;

create function public.closing_seen() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if app.closing_open(p) then update app.profiles set closing_seen = true where id = p.id; end if;
end $$;

-- What home_state does not have already. ahead: out of 100 other students who studied, how many studied less than this one
create function public.my_closing() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); mine bigint; begin
  if not app.closing_open(p) and p.role <> 'admin' then raise exception 'not_yet'; end if;
  mine := (select coalesce(sum(secs), 0) from app.study where user_id = p.id);
  return jsonb_build_object('open', app.closing_open(p),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(day, n) order by day), '[]') from (select day, sum(secs) n from app.study where user_id = p.id group by 1 having sum(secs) >= 60) d),
    'hours', (select jsonb_agg(coalesce(h.n, 0) order by g) from generate_series(0, 23) g left join (select hour, sum(secs) n from app.study_hours where user_id = p.id group by 1) h on h.hour = g),
    'best', app.best_streak(p.id),
    'answers', (select coalesce(sum(answers), 0) from app.activity where user_id = p.id), 'wrong', (select coalesce(sum(wrong), 0) from app.activity where user_id = p.id),
    'exams', (select jsonb_build_object('n', count(*), 'best', coalesce(max(pct), 0)) from app.exam_tries where user_id = p.id and done_at is not null),
    'ahead', (select case when count(*) >= 10 then floor(100.0 * count(*) filter (where n < mine) / count(*))::int end
      from (select sum(s.secs) n from app.study s join app.profiles w on w.id = s.user_id and w.role = 'student' where s.user_id <> p.id group by s.user_id having sum(s.secs) >= 60) o));
end $$;

revoke all on function app.closing_at(text), app.closing_open(app.profiles), public.closing_ask(), public.closing_seen(), public.my_closing() from public, anon, authenticated;
grant execute on function public.closing_ask(), public.closing_seen(), public.my_closing() to authenticated;
