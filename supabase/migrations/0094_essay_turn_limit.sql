-- The subject whose exam is next gets 24 marked answers a day, typed or photographed, and every other subject keeps
-- 8 between them (asked by the owner, 29 December). The turn moves by itself when an exam starts (two hours before
-- the end kept in app.finals). After the last exam every subject is back to 8.
create function app.essay_turn() returns text language sql stable security definer set search_path = '' as $$
  select subject from app.finals where major = 'mis' and ends - interval '2 hours' > now() order by ends limit 1 $$;
create function app.essay_cap(p_subject text) returns int language sql stable security definer set search_path = '' as $$
  select case when p_subject = app.essay_turn() then 24 else 8 end $$;
create function app.essay_left(p_user uuid, p_subject text) returns int language sql stable security definer set search_path = '' as $$
  select greatest(0, app.essay_cap(p_subject) - count(*))::int from app.essay_tries
   where user_id = p_user and at >= app.day_start() and (subject is not distinct from app.essay_turn()) = (p_subject is not distinct from app.essay_turn())
     and (state in ('done', 'unread') or state = 'sent' and at > now() - interval '3 minutes') $$;
revoke all on function app.essay_turn(), app.essay_cap(text), app.essay_left(uuid, text) from public, anon, authenticated;

do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.essay_list(text)'::regprocedure);
  b := replace(a, 'app.essay_left(p.id)', 'app.essay_left(p.id, p_subject), ''of'', app.essay_cap(p_subject)'); if a = b then raise exception 'essay_list'; end if; execute b;
  a := pg_get_functiondef('public.essay_state(text)'::regprocedure);
  b := replace(a, 'app.essay_left(p.id)', 'app.essay_left(p.id, split_part(p_id, '':'', 1)), ''of'', app.essay_cap(split_part(p_id, '':'', 1))'); if a = b then raise exception 'essay_state'; end if; execute b;
  a := pg_get_functiondef('public.essay_begin(uuid, text)'::regprocedure);
  b := replace(a, 'app.essay_left(p_user) = 0', 'app.essay_left(p_user, e.subject) = 0'); if a = b then raise exception 'essay_begin'; end if;
  -- the calls that failed are free, up to a point. The point moves with the limit, so a busy day does not lock anyone out
  a := b; b := replace(a, 'at > now() - interval ''1 day'') >= 30', 'at > now() - interval ''1 day'' and (subject is not distinct from app.essay_turn()) = (e.subject is not distinct from app.essay_turn())) >= (case when e.subject = app.essay_turn() then 60 else 30 end)'); if a = b then raise exception 'essay_begin_cap'; end if;
  execute b;
end $$;
-- the old app.essay_left(uuid) is left in place, unused
