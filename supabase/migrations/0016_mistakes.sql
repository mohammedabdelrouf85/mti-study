-- A question that was answered wrong at first pays half of its points when it is answered right later: 5 or 3 for MCQ,
-- 2 or 1 for true/false. Once a question, and not in the first 10 minutes, when the right answer is still on the mind.
-- A question that was right at first never gets it, so a mistake on purpose always pays less. Needs 0013.
do $$ begin if to_regprocedure('app.question_value(app.questions)') is null then raise exception 'شغّل ملف أسئلة الصح والغلط الأول'; end if; end $$;

alter table app.points drop constraint points_kind_check;
alter table app.points add constraint points_kind_check check (kind in ('card', 'mcq', 'game', 'exam', 'top', 'essay', 'time', 'streak', 'space', 'rank', 'fix'));
-- from when the mistake pays. Empty: nothing to pay, because it was right at first, was paid, or was only shown in the speed game
alter table app.attempts add column fix_from timestamptz;
update app.attempts set fix_from = now() where not first_ok and misses > 0;
create function app.fix_time() returns timestamptz language sql stable set search_path = '' as $$ select now() + interval '10 minutes' $$;

create or replace function app.record_answer(p_user uuid, p_q app.questions, p_ok boolean) returns int language plpgsql security definer set search_path = '' as $$
declare v int := 0; n int; t app.attempts; begin
  perform app.count_day(p_user, 0, 1, (not p_ok)::int, 0);
  insert into app.attempts (user_id, q_id, first_ok, last_ok, asks, misses, fix_from) values (p_user, p_q.id, p_ok, p_ok, 1, (not p_ok)::int, case when not p_ok then app.fix_time() end)
    on conflict (user_id, q_id) do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    if p_ok then v := app.question_value(p_q); perform app.pay(p_user, 'mcq', p_q.id, v); end if;
    return v;
  end if;
  select * into t from app.attempts where user_id = p_user and q_id = p_q.id for update;
  if not p_ok then
    if t.due <= app.today() then t.due := app.today() + 1; end if;
    if t.fix_from is not null then t.fix_from := app.fix_time(); end if;
  elsif t.fix_from <= now() then   -- in place of the points for coming back, never both for one answer
    v := app.question_value(p_q) / 2; perform app.pay(p_user, 'fix', p_q.id, v); t.fix_from := null;
    if t.due <= app.today() then t.box := t.box + 1; t.due := case t.box when 1 then app.today() + 3 when 2 then app.today() + 7 end; end if;
  elsif t.due <= app.today() and (select count(*) from app.points where user_id = p_user and at >= app.day_start() and kind = 'space') < app.space_cap() then
    v := (case when app.is_tf(p_q.data) then array[2, 4, 7] else array[4, 8, 15] end)[t.box + 1]; perform app.pay(p_user, 'space', p_q.id, v);
    t.box := t.box + 1; t.due := case t.box when 1 then app.today() + 3 when 2 then app.today() + 7 end;
  end if;
  update app.attempts set last_ok = p_ok, tries = tries + 1, asks = asks + 1, misses = misses + (not p_ok)::int, box = t.box, due = t.due, fix_from = t.fix_from where user_id = p_user and q_id = p_q.id;
  return v;
end $$;

do $$ declare a text; b text; begin
  -- a question left empty in a full exam counts as a mistake there, so it can be repaired too
  a := pg_get_functiondef('app.close_exam(uuid)'::regprocedure);
  b := replace(a, '(user_id, q_id, first_ok, last_ok) values (t.user_id, (r.question).id, false, false)', '(user_id, q_id, first_ok, last_ok, fix_from) values (t.user_id, (r.question).id, false, false, app.fix_time())'); if a = b then raise exception 'exam'; end if; execute b;
  a := pg_get_functiondef('public.subject_state(text)'::regprocedure);
  b := replace(a, '''waiting'',', '''fix'', (select coalesce(jsonb_object_agg(a.q_id, greatest(ceil(extract(epoch from a.fix_from - now())), 0)), ''{}'') from app.attempts a join app.questions q on q.id = a.q_id where a.user_id = p.id and a.fix_from is not null and q.subject = p_subject), ''waiting'','); if a = b then raise exception 'subject'; end if; execute b;
end $$;
revoke all on all functions in schema app from public, anon, authenticated;
