-- Every exam question gets time that fits it, and the clock of an exam is the sum of its questions.

create function app.words(p text) returns int language sql immutable set search_path = '' as $$
  select coalesce(cardinality(regexp_split_to_array(nullif(trim(p), ''), '\s+')), 0) $$;

-- Seconds for an average student on one question: 10 spare seconds, 20 to choose, and the reading at 3 words in 2 seconds.
-- Code adds 6 seconds a line, tables add 25. A question that needs working out adds 25, and 8 for every number in it.
-- Top exams are harder, so half as much again on everything but the spare seconds. Rounded up to 5.
create function app.question_secs(p_data jsonb, p_hard boolean) returns int language sql immutable set search_path = '' as $$
  with a as (select p_data ->> 'q' q, coalesce(p_data ->> 'code', '') code, p_data ? 'db' db,
      (select string_agg(x, ' ') from jsonb_array_elements_text(p_data -> 'o') x) o,
      regexp_count(p_data ->> 'q', '[0-9][0-9,.]*') n, (select count(*) filter (where x ~ '[0-9]') from jsonb_array_elements_text(p_data -> 'o') x) nums),
    b as (select 20 + (app.words(q) + app.words(o)) / 1.5
        + case when code <> '' then 6 * cardinality(string_to_array(trim(code, E'\n'), E'\n')) else 0 end + case when db then 25 else 0 end
        + case when code = '' and n >= 2 and nums >= 3 then 25 + 8 * least(n, 8) when nums = 4 then 15 else 0 end s from a)
  select least(greatest(ceil((10 + s * case when p_hard then 1.5 else 1 end) / 5) * 5, 45), 240)::int from b $$;

-- a written question: 10 spare seconds, 50 to think, the reading, and 3 seconds for every word of the model answer. From 2 to 7 minutes
create function app.written_secs(p jsonb) returns int language sql immutable set search_path = '' as $$
  select least(greatest(ceil((60 + app.words(p -> 'q' ->> 0) / 2.0 + 3 * app.words(coalesce(p ->> 's', (select string_agg(x, ' ') from jsonb_array_elements_text(case when jsonb_typeof(p -> 'a' -> 0) = 'array' then p -> 'a' -> 0 else '[]' end) x)))) / 10) * 10, 120), 420)::int $$;

-- secs is now always the time of the whole exam, whatever an import says
create function app.exam_time() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  new.secs := (select sum(app.question_secs(q.data, new.kind = 'top')) from app.any_question q where q.id = any(new.q_ids)) + coalesce((select sum(app.written_secs(w)) from jsonb_array_elements(new.written) w), 0);
  if new.kind = 'full' then new.secs := ceil(new.secs / 60.0) * 60; end if;
  return new;
end $$;
create trigger exam_time before insert or update on app.exams for each row execute function app.exam_time();
update app.exams set n = n;

-- each question of a try keeps the time it was given
alter table app.exam_items add column secs int not null default 90 check (secs > 0);
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.start_exam(text)'::regprocedure);
  b := replace(a, 'e.secs else (e.secs + 60) * array_length(e.q_ids, 1) end', 'e.secs else e.secs + 60 * array_length(e.q_ids, 1) end'); if a = b then raise exception 'start time'; end if; a := b;   -- a top exam leaves up to a minute to read each explanation
  b := replace(a, 'insert into app.exam_items (try_id, pos, q_id, mix)', 'insert into app.exam_items (try_id, pos, q_id, secs, mix)'); if a = b then raise exception 'start items'; end if; a := b;
  b := replace(a, 'over (order by random()), q, (select', 'over (order by random()), q, (select app.question_secs(z.data, e.kind = ''top'') from app.any_question z where z.id = q), (select'); if a = b then raise exception 'start secs'; end if; execute b;

  a := pg_get_functiondef('public.next_top(uuid)'::regprocedure);
  b := replace(a, 's int; begin', 's boolean; begin'); if a = b then raise exception 'next type'; end if; a := b;
  b := replace(a, 'select e.secs into s', 'select true into s'); if a = b then raise exception 'next check'; end if; a := b;
  b := replace(a, 'make_interval(secs => s + 1.5)', 'make_interval(secs => secs + 1.5)'); if a = b then raise exception 'next late'; end if; a := b;
  b := replace(a, '''left'', greatest(s -', '''secs'', i.secs, ''left'', greatest(i.secs -'); if a = b then raise exception 'next left'; end if; execute b;

  a := pg_get_functiondef('public.answer_top(uuid, integer, integer)'::regprocedure);
  b := replace(a, 'raise exception ''exam_over''; end if;', 'raise exception ''exam_over''; end if;
  lim := i.secs;'); if a = b then raise exception 'answer'; end if; execute b;

  a := pg_get_functiondef('app.exam_json(uuid)'::regprocedure);
  b := replace(a, '''choice'', i.choice,', '''choice'', i.choice, ''secs'', i.secs,'); if a = b then raise exception 'json'; end if; a := b;
  b := replace(a, 'jsonb_agg(w - ''a'' - ''s'' order by o)', 'jsonb_agg((w - ''a'' - ''s'') || jsonb_build_object(''secs'', app.written_secs(w)) order by o)'); if a = b then raise exception 'json written'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
