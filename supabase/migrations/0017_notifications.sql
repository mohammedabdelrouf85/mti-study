-- Notifications: the bell at the top of the site.
-- A row with no user is for everyone. A student can read only their own rows and the ones for everyone, and only an admin can send.
create table app.notices (
  id bigint generated always as identity primary key,
  user_id uuid references app.profiles on delete cascade,
  kind text not null check (kind in ('place', 'day', 'score', 'msg', 'update')),
  n int,                                 -- place and day: the place. score: the total that was reached
  pts int,                               -- day: the points that were won
  title text not null default '' check (length(title) <= 80),
  body text not null default '' check (length(body) <= 1000),
  at timestamptz not null default now(),
  check (kind not in ('place', 'day', 'score') or (user_id is not null and n is not null)),
  check (kind not in ('msg', 'update') or body <> '')
);
create index on app.notices (user_id, id desc);
create unique index one_score_notice on app.notices (user_id, n) where kind = 'score';
alter table app.notices enable row level security;
revoke all on app.notices from public, anon, authenticated;
alter table app.profiles add column notice_seen bigint not null default 0;   -- everything up to this id was opened

-- ---------- the automatic ones ----------
-- the biggest mark passed on the way from p_old to p_new, if any. The marks: these ones, then every 10,000
create function app.score_mark(p_old int, p_new int) returns int language sql immutable set search_path = '' as $$
  select max(m) from (select unnest(array[100, 250, 500, 1000, 2500, 5000, 10000, 15000]) m union all select (p_new / 10000) * 10000) x where m > p_old and m <= p_new $$;

-- the same order as the overall ranking on the board. Nobody has a place before the first point
create function app.place(p_id uuid, p_name text, p_total int) returns int language sql stable security definer set search_path = '' as $$
  select case when p_total > 0 then (select count(*)::int + 1 from app.profiles where id <> p_id and (total > p_total or (total = p_total and username < p_name))) end $$;

create function app.on_total() returns trigger language plpgsql security definer set search_path = '' as $$
declare a int := app.place(old.id, old.username, old.total); b int := app.place(new.id, new.username, new.total); m int := app.score_mark(old.total, new.total); begin
  if m is not null then insert into app.notices (user_id, kind, n) values (new.id, 'score', m) on conflict do nothing; end if;
  -- the top 10. The same place is told once a day, so two students who keep passing each other do not fill the list
  if b <= 10 and (a is null or b < a) and not exists (select 1 from app.notices where user_id = new.id and kind = 'place' and n = b and at >= app.day_start()) then
    delete from app.notices where user_id = new.id and kind = 'place' and id > new.notice_seen;   -- an older place that was not opened yet
    insert into app.notices (user_id, kind, n) values (new.id, 'place', b);
  end if;
  return null;
end $$;
create trigger on_total after update of total on app.profiles for each row when (new.total > old.total) execute function app.on_total();

-- the daily top 10, when the day closes. ref is day:place
create function app.on_day_won() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.notices (user_id, kind, n, pts) values (new.user_id, 'day', split_part(new.ref, ':', 2)::int, new.pts);
  return null;
end $$;
create trigger on_day_won after insert on app.points for each row when (new.kind = 'rank') execute function app.on_day_won();

-- ---------- reading ----------
create function app.notices_of(p_user uuid) returns setof app.notices language sql stable security definer set search_path = '' as $$
  select n.* from app.notices n join app.profiles p on p.id = p_user where n.user_id = p_user or (n.user_id is null and n.at >= p.created_at) $$;
create function app.notice_json(x app.notices) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'kind', x.kind, 'n', x.n, 'pts', x.pts, 'title', x.title, 'body', x.body, 'at', x.at) $$;
-- how many are new, and the newest of them
create function app.bell(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with u as (select x from app.notices_of(p_user) x where x.id > (select notice_seen from app.profiles where id = p_user))
  select jsonb_build_object('n', (select count(*) from u), 'last', (select app.notice_json(x) from u order by (x).id desc limit 1)) $$;

create function public.bell() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin return app.bell(p.id); end $$;
create function public.notices() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object('seen', p.notice_seen, 'list', (select coalesce(jsonb_agg(app.notice_json(x) order by (x).id desc), '[]') from (select x from app.notices_of(p.id) x order by x.id desc limit 50) l));
end $$;
create function public.notices_seen(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  update app.profiles set notice_seen = greatest(notice_seen, least(p_id, coalesce((select max(id) from app.notices_of(p.id)), 0))) where id = p.id and p_id is not null;
end $$;

-- ---------- the admin ----------
-- p_to is a username, and null is everyone. Gives back how many people it reached
create function public.admin_notify(p_to text, p_kind text, p_title text, p_body text) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid; t text := btrim(coalesce(p_title, '')); b text := btrim(coalesce(p_body, ''), E' \n\r\t'); begin
  perform app.need_admin();
  if p_kind is null or p_kind not in ('msg', 'update') or b = '' or length(b) > 1000 or length(t) > 80 then raise exception 'bad_notice'; end if;
  if p_to is not null then
    select id into u from app.profiles where username = p_to;
    if u is null then raise exception 'no_student'; end if;
  end if;
  insert into app.notices (user_id, kind, title, body) values (u, p_kind, t, b);
  return case when u is null then (select count(*) from app.profiles) else 1 end;
end $$;
-- what was sent, and how many opened it
create function public.admin_notices() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(app.notice_json(x) || jsonb_build_object('to', (select username from app.profiles where id = (x).user_id),
      'got', (select count(*) from app.profiles f where f.id = (x).user_id or ((x).user_id is null and f.created_at <= (x).at)),
      'opened', (select count(*) from app.profiles f where (f.id = (x).user_id or ((x).user_id is null and f.created_at <= (x).at)) and f.notice_seen >= (x).id)) order by (x).id desc), '[]')
    from (select x from app.notices x where x.kind in ('msg', 'update') order by x.id desc limit 50) l);
end $$;
create function public.admin_unnotify(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  delete from app.notices where id = p_id and kind in ('msg', 'update');
end $$;

-- ---------- what the pages already read ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''subs'', (', '''bell'', app.bell(p.id), ''subs'', ('); if a = b then raise exception 'home'; end if; execute b;
  a := pg_get_functiondef('public.touch(text, boolean, text, text, integer)'::regprocedure);
  b := replace(a, 'jsonb_build_object(''got'', got,', 'jsonb_build_object(''bell'', app.bell(p.id), ''got'', got,'); if a = b then raise exception 'touch'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''notices'', (select jsonb_agg(to_jsonb(x)) from app.notices x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

-- ---------- the first ones ----------
insert into app.notices (kind, title, body) values
  ('update', 'شرح المواد', 'بقى فيه شرح للمادة نفسها: السلايد وترجمته والشرح في نقط. مفتوح دلوقتي في Database 1 وInformation Systems Analysis وFinance، والباقي جاي.'),
  ('update', '500 سؤال صح وغلط في كل مادة', 'من الأهم للأقل، ومع كل جملة غلط تصحيحها. هتلاقيهم جوه كل مادة، وفي الكويزات والامتحانات كمان.'),
  ('update', 'الإشعارات وصلت', 'هنا هيوصلك كل جديد في الموقع، ولما تدخل في أول 10، ولما نقطك توصل لرقم كبير.');
insert into app.notices (user_id, kind, n) select id, 'score', m from (select id, app.score_mark(0, total) m from app.profiles) x where m is not null;
insert into app.notices (user_id, kind, n) select id, 'place', p from (select id, app.place(id, username, total) p from app.profiles) x where p <= 10;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.bell(), public.notices(), public.notices_seen(bigint), public.admin_notify(text, text, text, text), public.admin_notices(), public.admin_unnotify(bigint) from public, anon, authenticated;
grant execute on function public.bell(), public.notices(), public.notices_seen(bigint), public.admin_notify(text, text, text, text), public.admin_notices(), public.admin_unnotify(bigint) to authenticated;
