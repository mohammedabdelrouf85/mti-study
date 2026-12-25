-- The examples in the search bar: the topics students studied and searched for most in the last 7 days.
-- A search is counted by topic and day only: neither who searched nor what was typed is kept.
create table app.finds (part text not null references app.parts on delete cascade, day date not null, n int not null default 1, primary key (part, day));
create table app.hot (one boolean primary key default true check (one), at timestamptz not null, list jsonb not null);   -- the last answer, worked out again after 10 minutes
alter table app.finds enable row level security; alter table app.hot enable row level security;
revoke all on app.finds, app.hot from public, anon, authenticated;

-- a topic was opened from the search
create function public.found(p_part text) returns void language plpgsql security definer set search_path = '' as $$
declare u app.profiles := app.me(); begin
  insert into app.finds(part, day) select id, app.today() from app.parts where id = p_part on conflict (part, day) do update set n = app.finds.n + 1;
end $$;

-- one point for every student who answered or turned a card in the topic, and one for every time it was opened from the search
create function public.hot() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u app.profiles := app.me(); v jsonb; begin
  select list into v from app.hot where at > now() - interval '10 minutes'; if found then return v; end if;
  with did as (
      select a.user_id, p.id from app.parts p join app.attempts a on a.q_id = any(p.qs) where a.at > now() - interval '7 days'
      union all select c.user_id, p.id from app.parts p join app.card_states c on c.card_id = any(p.cards) where c.updated_at > now() - interval '7 days'),
    score as (select id, sum(k) k, sum(n) n from (select id, count(distinct user_id) k, count(*) n from did group by id
      union all select part, sum(f.n), 0 from app.finds f where day > app.today() - 7 group by part) x group by id)
  select coalesce(jsonb_agg(p.title ->> 0 order by s.k desc, s.n desc, s.id), '[]') into v from (select * from score order by k desc, n desc, id limit 8) s join app.parts p on p.id = s.id;
  insert into app.hot(at, list) values (now(), v) on conflict (one) do update set at = excluded.at, list = excluded.list;
  return v;
end $$;
revoke all on function public.found(text), public.hot() from public, anon, authenticated;
grant execute on function public.found(text), public.hot() to authenticated;
