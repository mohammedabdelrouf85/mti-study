-- At 10, 50 and 100 study hours a student is asked once what helps them study. Only the admin reads the answers.
-- At 50 and 100 they are also asked whether everyone may be told. Only a yes is ever sent, and only while the admin's switch is on.
create table app.hour_marks (
  user_id uuid not null references app.profiles (id) on delete cascade,
  mark int not null check (mark in (10, 50, 100)),
  helps text[] check (helps <@ array['quiet', 'sound', 'timer', 'friend', 'points', 'explain', 'night', 'morning']),
  note text check (char_length(note) <= 500),
  share boolean,                                                       -- may everyone be told? null: not asked or not answered
  sent_at timestamptz,                                                 -- when the notification to everyone went
  at timestamptz not null default now(),
  primary key (user_id, mark));
-- the notification to everyone starts switched off
create table app.hour_notice (one boolean primary key default true check (one), live boolean not null default false);
insert into app.hour_notice default values;
alter table app.hour_marks enable row level security; alter table app.hour_notice enable row level security;
revoke all on app.hour_marks, app.hour_notice from public, anon, authenticated;

-- Sends what was agreed to and not sent yet (one student and mark, or all of them). A name still under review waits. Gives back how many went.
create function app.tell_hours(p_user uuid default null, p_mark int default null) returns int language plpgsql security definer set search_path = '' as $$
declare r record; t text := 'إنجاز جديد في المذاكرة'; b text; n int := 0; begin
  if not (select live from app.hour_notice) then return 0; end if;
  for r in select m.user_id, m.mark, w.username, w.gender from app.hour_marks m join app.profiles w on w.id = m.user_id and w.role = 'student' and w.name_state = 'ok'
      where m.share and m.sent_at is null and (p_user is null or (m.user_id = p_user and m.mark = p_mark)) order by m.at for update of m loop
    b := r.username || case when r.gender = 'f' then ' وصلت ' else ' وصل ' end || r.mark || ' ساعة مذاكرة على الموقع 👏';
    insert into app.notices (kind, title, body) values ('update', t, b);
    insert into app.english (h, en) values (md5(t)::uuid, 'A new study milestone'), (md5(b)::uuid, r.username || ' reached ' || r.mark || ' study hours on the site 👏')
      on conflict (h) do nothing;
    update app.hour_marks set sent_at = now() where user_id = r.user_id and mark = r.mark;
    n := n + 1;
  end loop;
  return n;
end $$;

-- The mark to ask this student about now, or null: the highest one reached, once. Someone already far past a smaller one is not asked about it.
create function public.hour_ask() returns int language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); h numeric; m int; begin
  select coalesce(sum(secs), 0) / 3600.0 into h from app.study where user_id = p.id;
  m := case when h >= 100 then 100 when h >= 50 then 50 when h >= 10 then 10 end;
  return case when not exists (select 1 from app.hour_marks where user_id = p.id and mark >= m) then m end;
end $$;

-- With nothing but the mark: the question was shown, so it is not asked again. An empty call never removes an answer.
create function public.hour_answer(p_mark int, p_helps text[] default null, p_note text default null, p_share boolean default null) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_mark is null or p_mark not in (10, 50, 100) or (select coalesce(sum(secs), 0) from app.study where user_id = p.id) < p_mark * 3600 then raise exception 'bad_mark'; end if;
  insert into app.hour_marks as x (user_id, mark, helps, note, share)
    values (p.id, p_mark, nullif(p_helps, '{}'), nullif(left(btrim(p_note), 500), ''), case when p_mark > 10 then p_share end)
    on conflict (user_id, mark) do update set helps = coalesce(excluded.helps, x.helps), note = coalesce(excluded.note, x.note), share = coalesce(excluded.share, x.share);
  if p_share and p_mark > 10 then perform app.tell_hours(p.id, p_mark); end if;
end $$;

create function public.admin_hour_marks() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with s as (select m.*, w.username, w.name_state from app.hour_marks m join app.profiles w on w.id = m.user_id and w.role = 'student')
    select jsonb_build_object(
      'live', (select live from app.hour_notice),
      'waiting', (select count(*) from s where share and sent_at is null),
      'shown', (select count(*) from s),
      'who', (select coalesce(jsonb_agg(jsonb_build_object('u', username, 'mark', mark, 'helps', coalesce(to_jsonb(helps), '[]'), 'note', note, 'share', share,
        'sent', sent_at is not null, 'review', name_state <> 'ok', 'at', at) order by at desc), '[]') from s where helps is not null or note is not null or share is not null)));
end $$;

-- The switch. Turning it on also sends the ones who had already agreed. Gives back how many went.
create function public.admin_hour_notice(p_on boolean) returns int language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  if p_on is null then raise exception 'bad_value'; end if;
  update app.hour_notice set live = p_on where one;
  return app.tell_hours();
end $$;

do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''hour_marks'', (select jsonb_agg(to_jsonb(x)) from app.hour_marks x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on function app.tell_hours(uuid, int) from public, anon, authenticated;
revoke all on function public.hour_ask(), public.hour_answer(int, text[], text, boolean), public.admin_hour_marks(), public.admin_hour_notice(boolean) from public, anon, authenticated;
grant execute on function public.hour_ask(), public.hour_answer(int, text[], text, boolean), public.admin_hour_marks(), public.admin_hour_notice(boolean) to authenticated;
