-- "ثبّت معلوماتك": a question answered wrong comes back the next day, and if it is wrong again when it is back, three days later,
-- until it is answered right on or after its day. Answering it right before then does not take it off. No points of its own.

-- the day it is back. Empty: not waiting
alter table app.attempts add column redo date;
-- the questions that are wrong now. No triggers for this one: it is not study, and an open exam must not stop it
alter table app.attempts disable trigger user;
update app.attempts set redo = greatest((at at time zone 'Africa/Cairo')::date + 1, app.today()) where not last_ok;
alter table app.attempts enable trigger user;
create index on app.attempts (user_id, redo) where redo is not null;

create function app.redo_after(d date) returns date language sql stable set search_path = '' as $$
  select case when d is null then app.today() + 1 when d <= app.today() then app.today() + 3 else d end $$;

-- every answer goes through app.attempts: a new row that is wrong starts it, and a new answer on a row (asks goes up) moves it
create function app.set_redo() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then if not new.last_ok then new.redo := coalesce(new.redo, app.today() + 1); end if;
  elsif new.asks > old.asks then
    if not new.last_ok then new.redo := app.redo_after(old.redo); elsif old.redo <= app.today() then new.redo := null; end if;
  end if;
  return new;
end $$;
create trigger redo before insert or update on app.attempts for each row execute function app.set_redo();

-- the speed game and the challenge only added a row for a question never answered, so a wrong one there on an old question was lost
create or replace function app.game_missed() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid; begin
  if new.choice is not null and not new.ok then
    select user_id into u from app.games where id = new.game_id;
    update app.attempts set redo = app.redo_after(redo) where user_id = u and q_id = new.q_id;
    insert into app.attempts (user_id, q_id, first_ok, last_ok) values (u, new.q_id, false, false) on conflict do nothing;
  end if;
  return null;
end $$;
create or replace function app.duel_missed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.attempts set redo = app.redo_after(redo) where user_id = new.user_id and q_id = new.q_id;
  insert into app.attempts (user_id, q_id, first_ok, last_ok) values (new.user_id, new.q_id, false, false) on conflict do nothing;
  return null;
end $$;

-- the pages: which questions of a subject are back today, and how many per subject, today and later. Each change must find its place
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.subject_state(text)'::regprocedure);
  b := replace(a, '''waiting'', app.waiting(p.id, p_subject),', '''redo'', (select coalesce(jsonb_object_agg(a.q_id, 0), ''{}'') from app.attempts a join app.questions q on q.id = a.q_id where a.user_id = p.id and a.redo <= app.today() and q.subject = p_subject), ''waiting'', app.waiting(p.id, p_subject),'); if a = b then raise exception 'subject'; end if; execute b;
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''due'', coalesce(a.due, 0),', '''due'', coalesce(a.due, 0), ''redo'', coalesce(a.redo, 0), ''later'', coalesce(a.later, 0),'); if a = b then raise exception 'home'; end if; a := b;
  b := replace(a, 'count(*) filter (where x.due <= app.today()) due', 'count(*) filter (where x.due <= app.today()) due, count(*) filter (where x.redo <= app.today()) redo, count(*) filter (where x.redo > app.today()) later'); if a = b then raise exception 'home count'; end if; execute b;
end $$;
revoke all on all functions in schema app from public, anon, authenticated;
