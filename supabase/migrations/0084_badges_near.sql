-- Asked by Raouf: the admin competes for badges like any student, and a student sees every badge not yet won, the closest first.
-- Only the two numbers that everyone can already see are given about the leader: study time (honour board) and major points (rankings).
do $$ declare a text := pg_get_functiondef('app.refresh_badges()'::regprocedure); b text; x text; begin
  foreach x in array array['delete from app.badges b using app.profiles p where p.id = b.user_id and p.role = ''admin'';', ' and p.role <> ''admin''', ' where role <> ''admin'''] loop
    b := replace(a, x, ''); if a = b then raise exception 'refresh_badges: %', x; end if; a := b;
  end loop;
  execute a;
end $$;

create or replace function public.badges(p_name text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); f app.profiles; o jsonb; begin
  if p_name is null or p_name = p.username then f := p;
  else select * into f from app.profiles x where app.shown(x.id, x.username, x.name_state, p.id) = p_name order by x.created_at limit 1; end if;
  if f.id is null then raise exception 'no_student'; end if;
  o := jsonb_build_object('list', app.badges_of(f.id));
  if f.id <> p.id then return o; end if;
  return o || jsonb_build_object('mine', (select jsonb_build_object(
    'site', (select coalesce(sum(greatest(coalesce(a.secs, 0), coalesce(t.secs, 0))), 0) from (select day, secs from app.activity where user_id = p.id) a
        full join (select day, sum(secs) secs from app.study where user_id = p.id group by 1) t using (day)),
    'study', (select coalesce(sum(counted), 0) from app.study where user_id = p.id),
    'answered', count(*), 'rate', coalesce(round(100 * avg(first_ok::int)), 0),
    'streak', app.best_streak(p.id),
    'week', (select coalesce(sum(counted), 0) from app.study where user_id = p.id and day >= app.week_day()),
    'need', jsonb_build_object('site', app.badge_need('site_time'), 'study', app.badge_need('study_time'), 'rate', app.badge_need('rate'),
      'streak', app.badge_need('streak'), 'week', app.badge_need('week'), 'done', app.badge_need('done'))) from app.attempts where user_id = p.id)
    || jsonb_build_object(
    'lead_study', (select sum(t.counted) from app.badges b join app.study t on t.user_id = b.user_id where b.k = 'study_time'),
    -- the major where the student is nearest the leader; only the chosen one if there is one
    'major', (select jsonb_build_object('s', m.s, 'me', m.v, 'lead', l.v) from (
        select app.major_of(i.subject) s, sum(i.pts) v from app.points_in(p.id, '-infinity', 'infinity') i where i.subject is not null group by 1) m
      join app.badges b on b.k = 'major' and b.s = m.s
      cross join lateral (select sum(i.pts) v from app.points_in(b.user_id, '-infinity', 'infinity') i where i.subject is not null and app.major_of(i.subject) = m.s) l
      where coalesce(p.major, m.s) = m.s order by m.v::numeric / greatest(l.v, 1) desc limit 1),
    -- the unfinished subject with the most done: cards through a quiz and questions right
    'done', (select jsonb_build_object('s', x.subject, 'n', x.n, 'of', x.total) from (
        select s.key subject, coalesce(q.n, 0) + coalesce(c.n, 0) n,
          (select count(*) from app.questions where subject = s.key) + (select count(*) from app.cards where subject = s.key) total
        from app.subjects s
        left join (select q.subject, count(*) n from app.attempts a join app.questions q on q.id = a.q_id where a.user_id = p.id and a.last_ok group by 1) q on q.subject = s.key
        left join (select c.subject, count(*) n from app.card_states t join app.cards c on c.id = t.card_id where t.user_id = p.id and not t.waiting group by 1) c on c.subject = s.key) x
      where x.n > 0 and not exists (select 1 from app.badges b where b.user_id = p.id and b.k = 'done' and b.s = x.subject)
      order by x.n::numeric / greatest(x.total, 1) desc limit 1)));
end $$;
select app.refresh_badges();
