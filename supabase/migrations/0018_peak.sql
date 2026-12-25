-- The most users online at the same moment, for each Cairo day, and when. Online means the same as in the top strip:
-- the page reported in the last 2 minutes. Earlier days cannot be worked out, so it is counted from now on.
create table app.peaks (day date, admins boolean, n int not null, at timestamptz not null default now(), primary key (day, admins));   -- admins: counted with them
alter table app.peaks enable row level security;
revoke all on app.peaks from public, anon, authenticated;

create function app.count_peak() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  insert into app.peaks as k (day, admins, n)
    select app.today(), x.a, x.n from (select a, count(*) filter (where p.role = 'student' or a)::int n
      from app.profiles p, (values (false), (true)) v(a) where p.last_seen > now() - interval '2 minutes' group by a) x
    where x.n > coalesce((select o.n from app.peaks o where o.day = app.today() and o.admins = x.a), 0) order by x.a
    on conflict (day, admins) do update set n = excluded.n, at = excluded.at where excluded.n > k.n;
  return null;
end $$;
create trigger count_peak after update of last_seen on app.profiles for each row when (new.last_seen > old.last_seen) execute function app.count_peak();
-- what is true at this moment is the start
insert into app.peaks (day, admins, n) select app.today(), a, (select count(*) from app.profiles where last_seen > now() - interval '2 minutes' and (role = 'student' or a)) from (values (false), (true)) v(a);

do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.admin_days(int, boolean)'::regprocedure);
  b := replace(a, '''users'', (select count(*) from came where day = g.d),', '''users'', (select count(*) from came where day = g.d), ''peak'', (select jsonb_build_object(''n'', k.n, ''at'', k.at) from app.peaks k where k.day = g.d and k.admins = p_admins),'); if a = b then raise exception 'days'; end if; a := b;
  b := replace(a, '''subjects'', (select coalesce(', '''best'', (select jsonb_build_object(''n'', k.n, ''at'', k.at, ''from'', (select min(day) from app.peaks)) from app.peaks k where k.admins = p_admins order by k.n desc, k.at limit 1), ''subjects'', (select coalesce('); if a = b then raise exception 'best'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''peaks'', (select jsonb_agg(to_jsonb(x)) from app.peaks x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;
revoke all on all functions in schema app from public, anon, authenticated;
