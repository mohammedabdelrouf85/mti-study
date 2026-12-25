-- ---------- helpers (not callable from the browser) ----------
create function app.me() returns app.profiles language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles; begin
  select * into p from app.profiles where id = auth.uid();
  if p.id is null then raise exception 'no_profile' using errcode = 'P0001'; end if;
  return p;
end $$;

-- same, and holds the row so two taps at once cannot both count
create function app.me_locked() returns app.profiles language plpgsql security definer set search_path = '' as $$
declare p app.profiles; begin
  select * into p from app.profiles where id = auth.uid() for update;
  if p.id is null then raise exception 'no_profile' using errcode = 'P0001'; end if;
  return p;
end $$;

create function app.day_start() returns timestamptz language sql stable set search_path = '' as
$$ select date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo' $$;

-- the week starts on Saturday
create function app.span_start(p_span text) returns timestamptz language sql stable set search_path = '' as $$
  select case p_span
    when 'day' then app.day_start()
    when 'week' then (date_trunc('week', (now() at time zone 'Africa/Cairo') + interval '2 days') - interval '2 days') at time zone 'Africa/Cairo'
    when 'month' then date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'
    else '-infinity'::timestamptz end $$;

create function app.card_value(p_imp smallint, p_known boolean) returns int language sql immutable set search_path = '' as
$$ select case when p_imp = 1 then case when p_known then 6 else 2 end else case when p_known then 4 else 1 end end $$;

create function app.pay(p_user uuid, p_kind text, p_ref text, p_pts int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_pts <= 0 then return; end if;
  insert into app.points (user_id, kind, ref, pts) values (p_user, p_kind, p_ref, p_pts);
  update app.profiles set total = total + p_pts where id = p_user;
end $$;

-- records an answer; a question pays only the first time it is answered
create function app.record_answer(p_user uuid, p_q app.questions, p_ok boolean) returns int language plpgsql security definer set search_path = '' as $$
declare v int := 0; n int; begin
  insert into app.attempts (user_id, q_id, first_ok, last_ok) values (p_user, p_q.id, p_ok, p_ok)
    on conflict (user_id, q_id) do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    if p_ok then v := case when p_q.imp = 1 then 10 else 6 end; perform app.pay(p_user, 'mcq', p_q.id, v); end if;
  else
    update app.attempts set last_ok = p_ok, tries = tries + 1 where user_id = p_user and q_id = p_q.id;
  end if;
  return v;
end $$;

create function app.quiz_json(p_quiz uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p_quiz, 'items', jsonb_agg(jsonb_build_object(
    'pos', i.pos, 'q', i.q_id, 'choice', i.choice, 'ok', i.ok, 'pts', i.pts,
    'right', case when i.choice is null then null else q.ans end,
    'why', case when i.choice is null then null else q.why end) order by i.pos))
  from app.quiz_items i join app.questions q on q.id = i.q_id where i.quiz_id = p_quiz $$;

-- ---------- a profile is made together with the account ----------
create function app.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ? 'username' then
    insert into app.profiles (id, username, phone)
    values (new.id, lower(new.raw_user_meta_data ->> 'username'), new.raw_user_meta_data ->> 'phone');
  end if;
  return new;
end $$;
create trigger make_profile after insert on auth.users for each row execute function app.on_signup();

-- only the signup edge function (service role) may call this
create function public.signup_guard(p_ip text, p_username text) returns text language plpgsql security definer set search_path = '' as $$
declare h text := md5(coalesce(p_ip, '') || ':dof3a'); begin
  delete from app.signup_tries where at < now() - interval '1 day';
  if (select count(*) from app.signup_tries where ip_hash = h and at > now() - interval '1 hour') >= 60 then return 'slow'; end if;
  insert into app.signup_tries (ip_hash) values (h);
  if exists (select 1 from app.profiles where username = lower(p_username)) then return 'taken'; end if;
  return 'ok';
end $$;

-- ---------- what the browser may call ----------
create function public.my_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object(
    'id', p.id, 'username', p.username, 'avatar', p.avatar, 'phone', p.phone, 'admin', p.role = 'admin', 'total', p.total,
    'rank', (select count(*) + 1 from app.profiles where total > p.total),
    'people', (select count(*) from app.profiles),
    'today', (select coalesce(sum(pts), 0) from app.points where user_id = p.id and at >= app.day_start()),
    'yesterday', (select coalesce(sum(pts), 0) from app.points where user_id = p.id and at >= app.day_start() - interval '1 day' and at < app.day_start()),
    'cards', (select coalesce(jsonb_object_agg(card_id, known::int), '{}') from app.card_states where user_id = p.id),
    'qs', (select coalesce(jsonb_object_agg(q_id, last_ok::int), '{}') from app.attempts where user_id = p.id),
    'waiting', app.waiting(p.id),
    'quiz', (select app.quiz_json(id) from app.quizzes where user_id = p.id and done_at is null),
    'version', (select version from app.subjects where key = 'db1'));
end $$;

create function app.waiting(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('n', count(*), 'pts', coalesce(sum(greatest(app.card_value(c.imp, s.known) - s.paid, 0)), 0))
  from app.card_states s join app.cards c on c.id = s.card_id where s.user_id = p_user and s.waiting $$;

create function public.content(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.me();
  return (select jsonb_build_object('version', s.version, 'extra', s.extra,
    'cards', (select jsonb_agg(data || jsonb_build_object('id', id, 'm', imp, 't', topic) order by ord) from app.cards where subject = s.key),
    'qs', (select jsonb_agg(data || jsonb_build_object('id', id, 'm', imp, 't', topic) order by ord) from app.questions where subject = s.key))
    from app.subjects s where s.key = p_subject);
end $$;

create function public.rate_card(p_card text, p_known boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  if p_known is null or not exists (select 1 from app.cards where id = p_card) then raise exception 'bad_card'; end if;
  if exists (select 1 from app.quizzes where user_id = p.id and done_at is null)
     or (select count(*) from app.card_states where user_id = p.id and waiting and card_id <> p_card) >= 10 then
    raise exception 'quiz_due';
  end if;
  insert into app.card_states (user_id, card_id, known) values (p.id, p_card, p_known)
    on conflict (user_id, card_id) do update set known = excluded.known, waiting = true, updated_at = now();
  return app.waiting(p.id);
end $$;

-- 10 rated cards give 5 questions. Each question answers for two cards.
create function public.start_quiz() returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); z uuid; ids text[]; k int; i int; q text; begin
  select id into z from app.quizzes where user_id = p.id and done_at is null;
  if z is not null then return app.quiz_json(z); end if;
  select array_agg(card_id) into ids from (
    select s.card_id from app.card_states s join app.cards c on c.id = s.card_id
    where s.user_id = p.id and s.waiting
    order by greatest(app.card_value(c.imp, s.known) - s.paid, 0) desc, random() limit 10) x;
  if ids is null then raise exception 'no_cards'; end if;
  k := ceil(array_length(ids, 1) / 2.0);
  insert into app.quizzes (user_id) values (p.id) returning id into z;
  for i in 1..k loop
    select l.q_id into q from app.card_links l left join app.attempts a on a.q_id = l.q_id and a.user_id = p.id
      where l.card_id = ids[i] and not exists (select 1 from app.quiz_items it where it.quiz_id = z and it.q_id = l.q_id)
      order by a.tries nulls first, random() limit 1;
    if q is null then
      select x.id into q from app.questions x join app.cards c on c.id = ids[i] and c.subject = x.subject and c.topic = x.topic
        where not exists (select 1 from app.quiz_items it where it.quiz_id = z and it.q_id = x.id) order by random() limit 1;
    end if;
    insert into app.quiz_items (quiz_id, pos, q_id, card_id, cover_id) values (z, i, q, ids[i], ids[k + i]);
  end loop;
  return app.quiz_json(z);
end $$;

create function public.answer_quiz(p_quiz uuid, p_pos int, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); it app.quiz_items; q app.questions; good boolean; v int := 0; g int; s record; begin
  if p_choice is null or p_choice not between 0 and 3 then raise exception 'bad_choice'; end if;
  select i.* into it from app.quiz_items i join app.quizzes z on z.id = i.quiz_id
    where i.quiz_id = p_quiz and i.pos = p_pos and z.user_id = p.id and z.done_at is null;
  if it.quiz_id is null or it.choice is not null then raise exception 'answered'; end if;
  select * into q from app.questions where id = it.q_id;
  good := p_choice = q.ans;
  if good then
    for s in select st.card_id, app.card_value(c.imp, st.known) val, st.paid from app.card_states st join app.cards c on c.id = st.card_id
             where st.user_id = p.id and st.card_id in (it.card_id, it.cover_id) loop
      g := greatest(s.val - s.paid, 0);
      perform app.pay(p.id, 'card', s.card_id, g);
      update app.card_states set paid = paid + g, waiting = false where user_id = p.id and card_id = s.card_id;
      v := v + g;
    end loop;
  else   -- the card that was checked goes back to the learning pile
    update app.card_states set waiting = false, known = known and card_id <> it.card_id
      where user_id = p.id and card_id in (it.card_id, it.cover_id);
  end if;
  v := v + app.record_answer(p.id, q, good);
  update app.quiz_items set choice = p_choice, ok = good, pts = v where quiz_id = p_quiz and pos = p_pos;
  update app.quizzes set done_at = now() where id = p_quiz
    and not exists (select 1 from app.quiz_items where quiz_id = p_quiz and choice is null);
  return jsonb_build_object('ok', good, 'right', q.ans, 'why', q.why, 'pts', v, 'back', case when good then null else it.card_id end,
    'total', (select total from app.profiles where id = p.id), 'waiting', app.waiting(p.id));
end $$;

create function public.answer_question(p_q text, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); q app.questions; good boolean; v int; begin
  if p_choice is null or p_choice not between 0 and 3 then raise exception 'bad_choice'; end if;
  select * into q from app.questions where id = p_q;
  if q.id is null then raise exception 'bad_question'; end if;
  -- an open quiz must not be solved from the question bank
  if exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id
             where z.user_id = p.id and z.done_at is null and i.q_id = p_q and i.choice is null) then raise exception 'in_quiz'; end if;
  good := p_choice = q.ans;
  v := app.record_answer(p.id, q, good);
  return jsonb_build_object('ok', good, 'right', q.ans, 'why', q.why, 'pts', v, 'total', p.total + v);
end $$;

create function public.board(p_span text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (
    with s as (
      select f.id, f.username, f.avatar,
        case when p_span = 'all' then f.total else coalesce(x.pts, 0) end pts, coalesce(x.n, 0) n
      from app.profiles f left join (
        select user_id, sum(pts)::int pts, count(*)::int n from app.points where at >= app.span_start(p_span) group by user_id) x on x.user_id = f.id),
    r as (select *, row_number() over (order by pts desc, username) r from s)
    select jsonb_build_object(
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', username, 'a', avatar, 'pts', pts, 'n', n, 'me', id = p.id) order by r), '[]') from r where r <= 50 and pts > 0),
      'me', (select jsonb_build_object('r', r, 'pts', pts) from r where id = p.id), 'people', (select count(*) from r)));
end $$;

-- called when the page opens and once a minute while it is in use
create function public.touch(p_device text, p_opening boolean, p_doing text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); d text := case when p_device in ('phone', 'laptop') then p_device else '' end;
begin
  if p_opening or p.last_seen < now() - interval '30 minutes' then
    if not exists (select 1 from app.events where user_id = p.id and kind = 'in' and at > now() - interval '1 minute') then
      insert into app.events (user_id, kind, device) values (p.id, 'in', d);
    end if;
  end if;
  update app.profiles set last_seen = now(), device = d,
    doing = case when p_doing in ('cards', 'quiz', 'mcq', 'board', 'home') then p_doing else '' end where id = p.id;
  return jsonb_build_object('online', (select count(*) from app.profiles where last_seen > now() - interval '2 minutes'),
    'list', (select jsonb_agg(jsonb_build_object('u', username, 'a', avatar, 'doing', doing, 'ago', extract(epoch from now() - last_seen)::int) order by last_seen desc)
      from (select * from app.profiles order by last_seen desc limit 20) x));
end $$;

create function public.leave() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  insert into app.events (user_id, kind, device) values (p.id, 'out', p.device);
  update app.profiles set last_seen = now() - interval '2 minutes' where id = p.id;
end $$;

create function public.set_avatar(p_path text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_path !~ ('^' || p.id || '/[0-9]{10,16}\.jpg$') then raise exception 'bad_path'; end if;
  update app.profiles set avatar = p_path where id = p.id;
end $$;

create function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p.role = 'admin' then raise exception 'admin_account'; end if;
  insert into app.deletions (username) values (p.username);
  delete from auth.users where id = p.id;
end $$;

create function app.need_admin() returns void language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin if p.role <> 'admin' then raise exception 'not_admin' using errcode = '42501'; end if; end $$;

create function public.admin_view() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d timestamptz := app.day_start(); begin
  perform app.need_admin();
  return jsonb_build_object(
    'users', (select count(*) from app.profiles where role = 'student'),
    'admins', (select count(*) from app.profiles where role = 'admin'),
    'online', (select count(*) from app.profiles where role = 'student' and last_seen > now() - interval '2 minutes'),
    'new_today', (select count(*) from app.profiles where role = 'student' and created_at >= d),
    'active_today', (select count(*) from app.profiles where role = 'student' and last_seen >= d),
    'phones', (select count(*) from app.profiles where role = 'student' and device = 'phone'),
    'laptops', (select count(*) from app.profiles where role = 'student' and device = 'laptop'),
    'deleted', (select count(*) from app.deletions),
    'snapshot', (select max(day) from app.snapshots),
    'list', (select coalesce(jsonb_agg(to_jsonb(x) order by x.ago), '[]') from (
      select f.username u, f.avatar a, f.phone, f.role, f.device, f.total,
        extract(epoch from now() - f.last_seen)::int ago, f.created_at,
        (select max(at) from app.events e where e.user_id = f.id and e.kind = 'in') last_in,
        (select max(at) from app.events e where e.user_id = f.id and e.kind = 'out') last_out,
        (select coalesce(sum(pts), 0) from app.points t where t.user_id = f.id and t.at >= d) today
      from app.profiles f order by f.last_seen desc limit 500) x));
end $$;

-- ---------- copies, because the free plan has none ----------
create function app.dump() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('at', now(),
    'profiles', (select jsonb_agg(to_jsonb(x)) from app.profiles x),
    'card_states', (select jsonb_agg(to_jsonb(x)) from app.card_states x),
    'attempts', (select jsonb_agg(to_jsonb(x)) from app.attempts x),
    'points', (select jsonb_agg(to_jsonb(x)) from app.points x)) $$;
create function app.snapshot() returns void language sql security definer set search_path = '' as $$
  insert into app.snapshots (day, data) values ((now() at time zone 'Africa/Cairo')::date, app.dump())
    on conflict (day) do update set data = excluded.data;
  delete from app.snapshots where day < (now() at time zone 'Africa/Cairo')::date - 3 $$;
create function public.admin_backup() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform app.need_admin(); return app.dump(); end $$;

-- ---------- who may call what ----------
revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.signup_guard(text, text), public.my_state(), public.content(text), public.rate_card(text, boolean),
  public.start_quiz(), public.answer_quiz(uuid, int, int), public.answer_question(text, int), public.board(text),
  public.touch(text, boolean, text), public.leave(), public.set_avatar(text), public.delete_me(), public.admin_view(), public.admin_backup()
  from public, anon, authenticated;
grant execute on function public.signup_guard(text, text) to service_role;
grant execute on function public.my_state(), public.content(text), public.rate_card(text, boolean),
  public.start_quiz(), public.answer_quiz(uuid, int, int), public.answer_question(text, int), public.board(text),
  public.touch(text, boolean, text), public.leave(), public.set_avatar(text), public.delete_me(), public.admin_view(), public.admin_backup()
  to authenticated;
