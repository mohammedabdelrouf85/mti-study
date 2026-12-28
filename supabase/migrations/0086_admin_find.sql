-- The admin's search: a phone number or a name finds the account, and everything the site keeps about it is shown in one place.
-- For the admin only. Never here: the password, the recovery code, and the text of a student's private notes (privacy.html says
-- no admin page shows them), so of the notes there is only the number. Both functions only read.

create function public.admin_find(p_q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_q, ''))); d text; begin
  perform app.need_admin();
  if length(q) < 2 then return '[]'; end if;
  -- a number may come with Arabic digits, spaces, +20 or 0020. The accounts keep 01XXXXXXXXX
  d := translate(q, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  if d ~ '^[0-9+() .-]+$' then d := regexp_replace(regexp_replace(d, '[^0-9+]', '', 'g'), '^(\+|00)?20(?=1)', '0'); d := replace(d, '+', ''); else d := ''; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) - 'exact' - 'seen' order by x.exact desc, x.seen desc), '[]') from (
    select p.id, p.username u, p.phone, w.email, p.role, p.gender g, p.total, extract(epoch from now() - p.last_seen)::int ago, null::timestamptz gone,
        (p.username = q or p.phone = d) exact, p.last_seen seen
      from app.profiles p left join lateral (select a.email from auth.users a where a.id = p.id and a.email not like '%@users.invalid') w on true
      where strpos(p.username, q) > 0 or (length(d) >= 3 and strpos(p.phone, d) > 0) or strpos(lower(w.email), q) > 0
    union all
    select g.id, g.username, null, null, g.role, g.gender, g.total, null, g.gone_at, g.username = q, g.last_seen from app.gone_profiles g where strpos(g.username, q) > 0
    order by 10 desc, 11 desc limit 20) x);
end $$;

create function public.admin_user(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a app.all_profiles; p app.profiles; o jsonb; begin
  perform app.need_admin();
  select * into a from app.all_profiles where id = p_id limit 1;
  if a.id is null then raise exception 'no_user'; end if;
  select * into p from app.profiles where id = p_id;

  o := jsonb_build_object('id', a.id, 'u', a.username, 'role', a.role, 'g', a.gender, 'device', a.device, 'total', a.total,
    'created_at', a.created_at, 'last_seen', a.last_seen, 'gone', a.gone_at, 'self', a.self,
    'phone', p.phone, 'email', (select w.email from auth.users w where w.id = p_id and w.email not like '%@users.invalid'),
    'major', coalesce(p.major, (select major from app.gone_profiles where id = p_id)), 'nat', p.nationality, 'year', p.study_year, 'pic', p.pic,
    'name_state', p.name_state, 'ago', extract(epoch from now() - a.last_seen)::int,
    'rank', coalesce(a.rank, (select count(*) + 1 from app.profiles x where x.total > a.total and x.role = 'student')),
    'of', coalesce(a.people, (select count(*) from app.profiles where role = 'student')),
    'ask', (select name from app.name_asks where user_id = p_id),
    'renames', (select coalesce(jsonb_agg(jsonb_build_object('old', old, 'name', name, 'at', at) order by at desc), '[]') from app.name_log where user_id = p_id),
    'source', (select jsonb_build_object('k', r.source, 'note', r.note, 'by', (select username from app.profiles where id = r.invited_by)) from app.arrivals r where r.user_id = p_id),
    'invited', (select coalesce(jsonb_agg(x.username order by r.invited_at), '[]') from app.arrivals r join app.profiles x on x.id = r.user_id where r.invited_by = p_id));

  -- study, time, points
  o := o || jsonb_build_object(
    'kinds', (select coalesce(jsonb_object_agg(kind, n), '{}') from (select kind, sum(pts) n from app.all_points where user_id = p_id group by 1) x),
    'days', (select coalesce(jsonb_agg(to_jsonb(y) order by y.day desc), '[]') from (
        select day, sum(study)::int study, greatest(sum(site), sum(study))::int site, sum(pts)::int pts, sum(answers)::int answers, sum(wrong)::int wrong, sum(cards)::int cards from (
          select day, secs study, 0 site, 0 pts, 0 answers, 0 wrong, 0 cards from app.all_study where user_id = p_id
          union all select day, 0, secs, 0, answers, wrong, cards from app.all_activity where user_id = p_id
          union all select (at at time zone 'Africa/Cairo')::date, 0, 0, pts, 0, 0, 0 from app.all_points where user_id = p_id) x
        group by day order by day desc limit 60) y),
    'subs', (select coalesce(jsonb_object_agg(s.key, jsonb_build_object('study', coalesce(t.secs, 0), 'qs', coalesce(q.n, 0), 'right', coalesce(q.ok, 0), 'asks', coalesce(q.asks, 0), 'misses', coalesce(q.misses, 0), 'cards', coalesce(c.n, 0), 'known', coalesce(c.known, 0))), '{}')
        from app.subjects s
        left join (select subject, sum(secs) secs from app.all_study where user_id = p_id group by 1) t on t.subject = s.key
        left join (select x.subject, count(*) n, count(*) filter (where t.last_ok) ok, sum(t.asks) asks, sum(t.misses) misses from app.all_attempts t join app.questions x on x.id = t.q_id where t.user_id = p_id group by 1) q on q.subject = s.key
        left join (select x.subject, count(*) n, count(*) filter (where t.known) known from app.all_card_states t join app.cards x on x.id = t.card_id where t.user_id = p_id group by 1) c on c.subject = s.key
        where t.secs > 0 or q.n > 0 or c.n > 0),
    'missed', (select coalesce(jsonb_agg(to_jsonb(y) order by y.n desc, y.q), '[]') from (
        select coalesce(x.subject, c.subject) s, coalesce(x.data -> 'q' ->> 0, c.data -> 'q' ->> 0) q, max(m.times)::int n, bool_or(m.still) still
        from app.missed m
        left join (select id, subject, data from app.questions union all select id, subject, data from app.top_questions) x on m.kind <> 'cards' and x.id = m.id
        left join app.cards c on m.kind = 'cards' and c.id = m.id
        where m.user_id = p_id and (x.id is not null or c.id is not null) group by 1, 2 order by 3 desc limit 50) y),
    'events', (select coalesce(jsonb_agg(to_jsonb(y) order by y.at desc), '[]') from (select kind, device, at from app.all_events where user_id = p_id order by at desc limit 60) y));

  -- exams, essays, games, challenges between two
  o := o || jsonb_build_object(
    'exams', (select coalesce(jsonb_agg(jsonb_build_object('s', e.subject, 'kind', e.kind, 'n', e.n, 'pct', t.pct, 'hits', t.hits, 'of', t.n, 'at', coalesce(t.done_at, t.started_at), 'done', t.done_at is not null) order by t.started_at desc), '[]') from app.all_exam_tries t join app.exams e on e.id = t.exam_id where t.user_id = p_id),
    'essays', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'id', essay_id, 'score', score, 'state', state, 'at', at) order by at desc), '[]') from app.all_essay_tries where user_id = p_id),
    'games', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'score', score, 'hits', hits, 'at', done_at) order by done_at desc), '[]') from app.all_games where user_id = p_id and done_at is not null),
    'duels', (select coalesce(jsonb_agg(jsonb_build_object('s', d.subject, 'other', (select username from app.profiles where id = case when d.a = p_id then d.b else d.a end), 'state', d.state,
          'won', case when d.state = 'done' then case when d.winner is null then 'draw' when d.winner = p_id then 'won' else 'lost' end end, 'hits', me.hits, 'theirs', him.hits, 'at', d.created_at) order by d.created_at desc), '[]')
        from app.duels d left join app.duel_plays me on me.duel_id = d.id and me.user_id = p_id left join app.duel_plays him on him.duel_id = d.id and him.user_id <> p_id where p_id in (d.a, d.b)));

  -- what was written to the admin, and what the student said about the site
  o := o || jsonb_build_object(
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object('kind', t.kind, 'title', t.title, 'state', t.state, 'at', t.created_at,
          'msgs', (select coalesce(jsonb_agg(jsonb_build_object('admin', m.by_admin, 'why', m.why, 'body', m.body, 'at', m.at) order by m.at), '[]') from app.ticket_msgs m where m.ticket_id = t.id)) order by t.updated_at desc), '[]') from app.tickets t where t.user_id = p_id),
    'sent', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body, 'at', at) order by at desc), '[]') from app.notices where user_id = p_id and kind = 'msg'),
    'feedback', (select jsonb_build_object('stars', stars, 'tags', tags, 'body', body, 'at', at) from app.feedback where user_id = p_id),
    'surveys', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'questions', questions, 'explain', explain, 'plan', plan, 'note', note, 'at', at) order by at desc), '[]') from app.plan_surveys where user_id = p_id),
    'feels', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'rate', rate, 'note', note, 'at', at) order by at desc), '[]') from app.exam_feels where user_id = p_id),
    'grades', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'want', want, 'got', got, 'declined', declined) order by subject), '[]') from app.grades where user_id = p_id),
    'helps', (select coalesce(jsonb_agg(jsonb_build_object('mark', mark, 'helps', helps, 'note', note, 'share', share, 'at', at) order by mark), '[]') from app.hour_marks where user_id = p_id),
    'votes', (select count(*) from app.all_easy_votes where user_id = p_id),
    'moods', (select count(*) from app.q_moods where user_id = p_id),
    'confused', (select count(*) from app.confused where user_id = p_id));

  -- with other students
  o := o || jsonb_build_object(
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('u', x.username, 'state', f.state, 'mine', f.a = p_id, 'at', f.at) order by f.state = 'yes' desc, f.at desc), '[]')
        from app.friends f join app.profiles x on x.id = case when f.a = p_id then f.b else f.a end where p_id in (f.a, f.b)),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('body', body, 'state', state, 'comment', parent is not null, 'at', at) order by at desc), '[]') from (select * from app.posts where user_id = p_id order by at desc limit 50) x),
    'asks', (select coalesce(jsonb_agg(jsonb_build_object('s', k.subject, 'sent', k.from_id = p_id, 'other', (select username from app.profiles where id = case when k.from_id = p_id then k.to_id else k.from_id end), 'state', k.state, 'at', k.at,
          'texts', (select coalesce(jsonb_agg(jsonb_build_object('mine', t.user_id = p_id, 'body', t.body, 'state', t.state) order by t.id), '[]') from app.ask_texts t where t.ask_id = k.id)) order by k.at desc), '[]')
        from (select * from app.asks where p_id in (from_id, to_id) order by at desc limit 30) k),
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 's', s, 'since', since) order by since), '[]') from app.badges where user_id = p_id),
    'challenges', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'solo', j.challenge_id is null, 'hours', j.hours, 'need', j.need, 'starts', j.starts, 'ends', j.ends, 'done', j.done_at, 'paid', j.paid) order by j.at desc), '[]')
        from app.challenge_joins j left join app.challenges c on c.id = j.challenge_id where j.user_id = p_id),
    'goals', (select jsonb_build_object('set', count(*), 'done', count(paid)) from app.goals where user_id = p_id),
    'spins', (select jsonb_build_object('n', count(*), 'done', count(done_at)) from app.spins where user_id = p_id),
    'streak', case when p.id is null then null else jsonb_build_object('now', app.streak(p_id), 'best', app.best_streak(p_id)) end,
    'notes', (select count(*) from app.student_notes where user_id = p_id));
  return o;
end $$;

revoke all on function public.admin_find(text), public.admin_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_find(text), public.admin_user(uuid) to authenticated;
