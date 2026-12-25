-- ---------- accounts ----------
-- Only two ways make a profile: the signup function (username@users.invalid) and finish_profile after Google.
-- Before this, someone who called the auth address directly with a real email could bring their own username and skip the limits.
create or replace function app.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email = lower(new.raw_user_meta_data ->> 'username') || '@users.invalid' then
    insert into app.profiles (id, username, phone)
    values (new.id, lower(new.raw_user_meta_data ->> 'username'), new.raw_user_meta_data ->> 'phone');
  end if;
  return new;
end $$;

-- someone who came in with Google picks a username and gives the WhatsApp number
create function public.finish_profile(p_username text, p_phone text) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); n text := lower(trim(p_username)); begin
  if u is null or not exists (select 1 from auth.identities where user_id = u and provider = 'google') then raise exception 'not_google' using errcode = '42501'; end if;
  if n is null or n !~ '^[a-z0-9_.]{3,20}$' then return 'username'; end if;
  if p_phone is null or p_phone !~ '^01[0125][0-9]{8}$' then return 'phone'; end if;
  if exists (select 1 from app.profiles where id = u) then return 'ok'; end if;
  begin insert into app.profiles (id, username, phone) values (u, n, p_phone);
  exception when unique_violation then return 'taken'; end;
  return 'ok';
end $$;

-- ---------- study time, in real seconds ----------
create table app.study (
  user_id uuid not null references app.profiles on delete cascade,
  subject text not null references app.subjects,
  day date not null,
  secs int not null check (secs between 0 and 86400),
  primary key (user_id, subject, day)
);
create index on app.study (subject);
create index on app.study (day);
alter table app.study enable row level security;
revoke all on app.study from public, anon, authenticated;
alter table app.profiles add column study_at timestamptz not null default '-infinity';

create function app.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- The page counts seconds in which the student was active inside a subject and sends them about once a minute.
-- They can never be more than the time that really passed since the last count, so two tabs or a made-up number gain nothing.
drop function public.touch(text, boolean, text);
create function public.touch(p_device text, p_opening boolean, p_doing text, p_subject text default null, p_secs int default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); d text := case when p_device in ('phone', 'laptop') then p_device else '' end; s int := 0;
begin
  if p_opening or p.last_seen < now() - interval '30 minutes' then
    if not exists (select 1 from app.events where user_id = p.id and kind = 'in' and at > now() - interval '1 minute') then
      insert into app.events (user_id, kind, device) values (p.id, 'in', d);
    end if;
  end if;
  if p_secs > 0 and exists (select 1 from app.subjects where key = p_subject) then
    s := least(p_secs, 90, case when p.study_at = '-infinity' then 90 else floor(extract(epoch from now() - p.study_at))::int end);
    if s > 0 then
      insert into app.study (user_id, subject, day, secs) values (p.id, p_subject, app.today(), s)
        on conflict (user_id, subject, day) do update set secs = least(app.study.secs + excluded.secs, 86400);
    end if;
  end if;
  update app.profiles set last_seen = now(), device = d, study_at = case when s > 0 then now() else study_at end,
    doing = case when p_doing in ('cards', 'quiz', 'mcq', 'game', 'board', 'home') then p_doing else '' end where id = p.id;
  return jsonb_build_object('online', (select count(*) from app.profiles where last_seen > now() - interval '2 minutes'),
    'list', (select jsonb_agg(jsonb_build_object('u', username, 'a', avatar, 'doing', doing, 'ago', extract(epoch from now() - last_seen)::int) order by last_seen desc)
      from (select * from app.profiles order by last_seen desc limit 20) x));
end $$;

-- ---------- one quiz and one set of 10 cards per subject ----------
alter table app.quizzes add column subject text not null default 'db1' references app.subjects;
alter table app.quizzes alter column subject drop default;
create index on app.quizzes (subject);
drop index app.one_open_quiz;
create unique index one_open_quiz on app.quizzes (user_id, subject) where done_at is null;

create function app.waiting(p_user uuid, p_subject text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('n', count(*), 'pts', coalesce(sum(greatest(app.card_value(c.imp, s.known) - s.paid, 0)), 0))
  from app.card_states s join app.cards c on c.id = s.card_id where s.user_id = p_user and s.waiting and c.subject = p_subject $$;

create or replace function public.rate_card(p_card text, p_known boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); k text; begin
  select subject into k from app.cards where id = p_card;
  if p_known is null or k is null then raise exception 'bad_card'; end if;
  if exists (select 1 from app.quizzes where user_id = p.id and subject = k and done_at is null)
     or (select count(*) from app.card_states s join app.cards c on c.id = s.card_id where s.user_id = p.id and s.waiting and c.subject = k and s.card_id <> p_card) >= 10 then
    raise exception 'quiz_due';
  end if;
  insert into app.card_states (user_id, card_id, known) values (p.id, p_card, p_known)
    on conflict (user_id, card_id) do update set known = excluded.known, waiting = true, updated_at = now();
  return app.waiting(p.id, k);
end $$;

drop function public.start_quiz();
create function public.start_quiz(p_subject text default 'db1') returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); z uuid; ids text[]; k int; i int; q text; begin
  select id into z from app.quizzes where user_id = p.id and subject = p_subject and done_at is null;
  if z is not null then return app.quiz_json(z); end if;
  select array_agg(card_id) into ids from (
    select s.card_id from app.card_states s join app.cards c on c.id = s.card_id
    where s.user_id = p.id and s.waiting and c.subject = p_subject
    order by greatest(app.card_value(c.imp, s.known) - s.paid, 0) desc, random() limit 10) x;
  if ids is null then raise exception 'no_cards'; end if;
  k := ceil(array_length(ids, 1) / 2.0);
  insert into app.quizzes (user_id, subject) values (p.id, p_subject) returning id into z;
  for i in 1..k loop
    select l.q_id into q from app.card_links l left join app.attempts a on a.q_id = l.q_id and a.user_id = p.id
      where l.card_id = ids[i] and not exists (select 1 from app.quiz_items it where it.quiz_id = z and it.q_id = l.q_id)
      order by a.tries nulls first, random() limit 1;
    if q is null then
      select x.id into q from app.questions x join app.cards c on c.id = ids[i] and c.subject = x.subject
        where not exists (select 1 from app.quiz_items it where it.quiz_id = z and it.q_id = x.id) order by x.topic = c.topic desc, random() limit 1;
    end if;
    insert into app.quiz_items (quiz_id, pos, q_id, card_id, cover_id) values (z, i, q, ids[i], ids[k + i]);
  end loop;
  return app.quiz_json(z);
end $$;

create or replace function public.answer_quiz(p_quiz uuid, p_pos int, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    'total', (select total from app.profiles where id = p.id), 'waiting', app.waiting(p.id, q.subject));
end $$;

-- ---------- what the pages read ----------
create function public.home_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object(
    'id', p.id, 'username', p.username, 'avatar', p.avatar, 'phone', p.phone, 'admin', p.role = 'admin', 'total', p.total,
    'rank', (select count(*) + 1 from app.profiles where total > p.total),
    'people', (select count(*) from app.profiles),
    'today', (select coalesce(sum(pts), 0) from app.points where user_id = p.id and at >= app.day_start()),
    'yesterday', (select coalesce(sum(pts), 0) from app.points where user_id = p.id and at >= app.day_start() - interval '1 day' and at < app.day_start()),
    'secs_yesterday', (select coalesce(sum(secs), 0) from app.study where user_id = p.id and day = app.today() - 1),
    'subs', (select jsonb_object_agg(s.key, jsonb_build_object('version', s.version, 'cards', c.n, 'qs', q.n,
        'seen', coalesce(cs.n, 0), 'known', coalesce(cs.known, 0), 'done', coalesce(a.n, 0), 'ok', coalesce(a.ok, 0), 'secs', coalesce(t.secs, 0), 'secs_today', coalesce(t.today, 0)))
      from app.subjects s
      join (select subject, count(*) n from app.cards group by 1) c on c.subject = s.key
      join (select subject, count(*) n from app.questions group by 1) q on q.subject = s.key
      left join (select c.subject, count(*) n, count(*) filter (where x.known) known from app.card_states x join app.cards c on c.id = x.card_id where x.user_id = p.id group by 1) cs on cs.subject = s.key
      left join (select q.subject, count(*) n, count(*) filter (where x.last_ok) ok from app.attempts x join app.questions q on q.id = x.q_id where x.user_id = p.id group by 1) a on a.subject = s.key
      left join (select subject, sum(secs) secs, sum(secs) filter (where day = app.today()) today from app.study where user_id = p.id group by 1) t on t.subject = s.key));
end $$;

create function public.subject_state(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object('version', (select version from app.subjects where key = p_subject),
    'cards', (select coalesce(jsonb_object_agg(s.card_id, s.known::int), '{}') from app.card_states s join app.cards c on c.id = s.card_id where s.user_id = p.id and c.subject = p_subject),
    'qs', (select coalesce(jsonb_object_agg(a.q_id, a.last_ok::int), '{}') from app.attempts a join app.questions q on q.id = a.q_id where a.user_id = p.id and q.subject = p_subject),
    'waiting', app.waiting(p.id, p_subject),
    'quiz', (select app.quiz_json(id) from app.quizzes where user_id = p.id and subject = p_subject and done_at is null));
end $$;

create or replace function public.admin_view() returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
    'secs_today', (select coalesce(sum(s.secs), 0) from app.study s join app.profiles f on f.id = s.user_id where s.day = app.today() and f.role = 'student'),
    'snapshot', (select max(day) from app.snapshots),
    'list', (select coalesce(jsonb_agg(to_jsonb(x) order by x.ago), '[]') from (
      select f.username u, f.avatar a, f.phone, f.role, f.device, f.total,
        extract(epoch from now() - f.last_seen)::int ago, f.created_at,
        (select max(at) from app.events e where e.user_id = f.id and e.kind = 'in') last_in,
        (select max(at) from app.events e where e.user_id = f.id and e.kind = 'out') last_out,
        (select coalesce(sum(pts), 0) from app.points t where t.user_id = f.id and t.at >= d) today,
        (select coalesce(jsonb_object_agg(k, v), '{}') from (select subject k, sum(secs) v from app.study t where t.user_id = f.id group by 1) z) study,
        (select coalesce(sum(secs), 0) from app.study t where t.user_id = f.id and t.day = app.today()) secs_today
      from app.profiles f order by f.last_seen desc limit 500) x));
end $$;

create or replace function app.dump() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('at', now(),
    'profiles', (select jsonb_agg(to_jsonb(x)) from app.profiles x),
    'card_states', (select jsonb_agg(to_jsonb(x)) from app.card_states x),
    'attempts', (select jsonb_agg(to_jsonb(x)) from app.attempts x),
    'points', (select jsonb_agg(to_jsonb(x)) from app.points x),
    'study', (select jsonb_agg(to_jsonb(x)) from app.study x)) $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.finish_profile(text, text), public.touch(text, boolean, text, text, int), public.start_quiz(text), public.home_state(), public.subject_state(text) from public, anon, authenticated;
grant execute on function public.finish_profile(text, text), public.touch(text, boolean, text, text, int), public.start_quiz(text), public.home_state(), public.subject_state(text) to authenticated;
