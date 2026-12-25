-- True/false questions. They live in app.questions with "tf" in their data and two options, True (0) and False (1).
-- They have their own section, come after the 5 MCQ of a card quiz, and close the question part of the full exams.
-- A guess is right half of the time, so they pay less than MCQ, never confirm a card, and stay out of the speed game.

create function app.is_tf(p_data jsonb) returns boolean language sql immutable set search_path = '' as $$ select p_data ? 'tf' $$;
create function app.question_value(p_q app.questions) returns int language sql immutable set search_path = '' as $$
  select case when p_q.data ? 'tf' then case when p_q.imp = 1 then 4 else 2 end when p_q.imp = 1 then 10 else 6 end $$;

do $$ declare a text; b text; begin
  a := pg_get_functiondef('app.record_answer(uuid, app.questions, boolean)'::regprocedure);
  b := replace(a, 'v := case when p_q.imp = 1 then 10 else 6 end;', 'v := app.question_value(p_q);'); if a = b then raise exception 'first pay'; end if; a := b;
  b := replace(a, 'v := (array[4, 8, 15])[t.box + 1];', 'v := (case when app.is_tf(p_q.data) then array[2, 4, 7] else array[4, 8, 15] end)[t.box + 1];'); if a = b then raise exception 'spaced pay'; end if; execute b;

  a := pg_get_functiondef('public.start_game(text)'::regprocedure);
  b := replace(a, 'where q.subject = p_subject order by', 'where q.subject = p_subject and not app.is_tf(q.data) order by'); if a = b then raise exception 'game'; end if; a := b;
  b := replace(a, 'from app.questions where subject = p_subject)', 'from app.questions where subject = p_subject and not app.is_tf(data))'); if a = b then raise exception 'game count'; end if; execute b;

  a := pg_get_functiondef('public.answer_question(text, integer)'::regprocedure);
  b := replace(a, 'raise exception ''bad_question''; end if;', 'raise exception ''bad_question''; end if;
  if p_choice >= jsonb_array_length(q.data -> ''o'') then raise exception ''bad_choice''; end if;'); if a = b then raise exception 'choice'; end if; execute b;

  -- a true/false question in a quiz pays for itself only and leaves the cards alone
  a := pg_get_functiondef('public.answer_quiz(uuid, integer, integer)'::regprocedure);
  b := replace(a, 'good := p_choice = q.ans;', 'if p_choice >= jsonb_array_length(q.data -> ''o'') then raise exception ''bad_choice''; end if;
  good := p_choice = q.ans;'); if a = b then raise exception 'quiz choice'; end if; a := b;
  b := replace(a, 'if good then', 'if app.is_tf(q.data) then null;
  elsif good then'); if a = b then raise exception 'quiz cards'; end if; a := b;
  b := replace(a, 'case when good then null else it.card_id end', 'case when good or app.is_tf(q.data) then null else it.card_id end'); if a = b then raise exception 'quiz back'; end if; execute b;

  -- exams: true/false come after the MCQ, and True always stands first
  a := pg_get_functiondef('public.start_exam(text)'::regprocedure);
  b := replace(a, 'row_number() over (order by random()), q,', 'row_number() over (order by exists (select 1 from app.questions z where z.id = q and app.is_tf(z.data)), random()), q,'); if a = b then raise exception 'exam order'; end if; a := b;
  b := replace(a, '(select array_agg(g order by random()) from generate_series(0, 3) g where q is not null)', 'case when exists (select 1 from app.questions z where z.id = q and app.is_tf(z.data)) then array[0, 1]::smallint[] else (select array_agg(g order by random()) from generate_series(0, 3) g where q is not null) end'); if a = b then raise exception 'exam mix'; end if; execute b;
  a := pg_get_functiondef('public.exam_list(text)'::regprocedure);
  b := replace(a, '''qs'', array_length(e.q_ids, 1),', '''qs'', array_length(e.q_ids, 1), ''tf'', (select count(*) from app.questions z where z.id = any(e.q_ids) and app.is_tf(z.data)),'); if a = b then raise exception 'exam list'; end if; execute b;

  -- a statement with sums in it needs time to work them out
  a := pg_get_functiondef('app.question_secs(jsonb, boolean)'::regprocedure);
  b := replace(a, 'case when code = ''''', 'case when p_data ? ''tf'' then case when code = '''' and n >= 3 then 20 + 4 * least(n, 8) else 0 end when code = '''''); if a = b then raise exception 'secs'; end if; execute b;
end $$;

-- p_version is the content version the page holds. A page that was opened before the last update gets no question it cannot show.
drop function public.start_quiz(text);
create function public.start_quiz(p_subject text default 'db1', p_version int default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); z uuid; ids text[]; k int; i int; q text; n int; begin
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
    select l.q_id into q from app.card_links l join app.questions x on x.id = l.q_id left join app.attempts a on a.q_id = l.q_id and a.user_id = p.id
      where l.card_id = ids[i] and not app.is_tf(x.data) and not exists (select 1 from app.quiz_items it where it.quiz_id = z and it.q_id = l.q_id)
      order by a.tries nulls first, random() limit 1;
    if q is null then
      select x.id into q from app.questions x join app.cards c on c.id = ids[i] and c.subject = x.subject
        where not app.is_tf(x.data) and not exists (select 1 from app.quiz_items it where it.quiz_id = z and it.q_id = x.id) order by x.topic = c.topic desc, random() limit 1;
    end if;
    insert into app.quiz_items (quiz_id, pos, q_id, card_id, cover_id) values (z, i, q, ids[i], ids[k + i]);
  end loop;
  -- 3 true/false after 5 MCQ: on the same cards first, then on their topics, new ones before old ones
  if p_version = (select version from app.subjects where key = p_subject) then
    n := round(k * .6);
    insert into app.quiz_items (quiz_id, pos, q_id, card_id)
      select z, k + row_number() over (order by y.r), y.id, y.card from (
        select x.id, x.card, row_number() over (order by x.old, x.linked desc, x.imp, random()) r from (
          select distinct on (t.id) t.id, c.id card, t.imp, a.q_id is not null old, l.q_id is not null linked
          from unnest(ids) with ordinality u(id, o) join app.cards c on c.id = u.id
          join app.questions t on t.subject = c.subject and t.topic = c.topic and app.is_tf(t.data)
          left join app.card_links l on l.card_id = c.id and l.q_id = t.id left join app.attempts a on a.q_id = t.id and a.user_id = p.id
          order by t.id, l.q_id is not null desc, u.o) x) y where y.r <= n;
  end if;
  return app.quiz_json(z);
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.start_quiz(text, int) from public, anon, authenticated;
grant execute on function public.start_quiz(text, int) to authenticated;
