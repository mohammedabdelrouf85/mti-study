-- Finance: a written question stands in place of the quiz after the cards (asked by the owner, 30 December: its final has no MCQ).
-- The points of the cards still wait until something is solved: the first time a question gets 5 of 10 or more, 10 waiting cards are paid,
-- the same number a quiz covers. A student who skips the question goes on, and the points keep waiting.
-- The site has the same list of subjects (src/only.js).
create function app.no_mcq(p_subject text) returns boolean language sql immutable set search_path = '' as $$ select p_subject = any (array['fin']) $$;
-- how many cards can wait before new ones stop
create function app.card_stop(p_subject text) returns int language sql immutable set search_path = '' as $$ select case when app.no_mcq(p_subject) then 1000 else 10 end $$;

create or replace function public.rate_card(p_card text, p_known boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); k text; begin
  select subject into k from app.cards where id = p_card;
  if p_known is null or k is null then raise exception 'bad_card'; end if;
  if not app.no_mcq(k) and exists (select 1 from app.quizzes where user_id = p.id and subject = k and done_at is null)
     or (select count(*) from app.card_states s join app.cards c on c.id = s.card_id where s.user_id = p.id and s.waiting and c.subject = k and s.card_id <> p_card) >= app.card_stop(k) then
    raise exception 'quiz_due';
  end if;
  insert into app.card_states (user_id, card_id, known) values (p.id, p_card, p_known)
    on conflict (user_id, card_id) do update set known = excluded.known, waiting = true, updated_at = now();
  return app.waiting(p.id, k);
end $$;

-- 10 waiting cards, the ones worth most first
create function app.pay_cards(p_user uuid, p_subject text) returns int language plpgsql security definer set search_path = '' as $$
declare s record; v int := 0; begin
  for s in select x.card_id, greatest(app.card_value(c.imp, x.known) - x.paid, 0) g from app.card_states x join app.cards c on c.id = x.card_id
           where x.user_id = p_user and x.waiting and c.subject = p_subject order by 2 desc, x.updated_at limit 10 loop
    perform app.pay(p_user, 'card', s.card_id, s.g);
    update app.card_states set paid = paid + s.g, waiting = false where user_id = p_user and card_id = s.card_id;
    v := v + s.g;
  end loop;
  return v;
end $$;

create or replace function public.essay_end(p_try uuid, p_state text, p_score numeric, p_result jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare t app.essay_tries; v int := 0; c int := 0; begin
  if p_state not in ('done', 'unread', 'failed') then raise exception 'bad_state'; end if;
  perform 1 from app.profiles where id = (select user_id from app.essay_tries where id = p_try) for update;
  select * into t from app.essay_tries where id = p_try and state = 'sent';
  if t.id is null then return; end if;
  -- 2 points for each mark, for the first marked paper of a question and from 5 of 10. Nothing when the student has
  -- already seen the model answer at the end of the exam that holds this question
  if p_state = 'done' and p_score >= 5 and not exists (select 1 from app.essay_tries where user_id = t.user_id and essay_id = t.essay_id and state = 'done')
    and not exists (select 1 from app.essays s join app.exams e on e.subject = s.subject and e.kind = 'full' and e.n = s.n / 100 join app.exam_tries x on x.exam_id = e.id where s.id = t.essay_id and x.user_id = t.user_id and x.done_at is not null)
    and not exists (select 1 from app.essay_extra s join app.exams e on e.subject = s.subject and e.kind = 'full' and e.written @> jsonb_build_array(s.w) join app.exam_tries x on x.exam_id = e.id where s.id = t.essay_id and x.user_id = t.user_id and x.done_at >= s.added) then
    v := round(p_score * 2); perform app.pay(t.user_id, 'essay', t.essay_id, v);
  end if;
  if p_state = 'done' and p_score >= 5 and app.no_mcq(t.subject) and not exists (select 1 from app.essay_tries where user_id = t.user_id and essay_id = t.essay_id and state = 'done' and score >= 5) then
    c := app.pay_cards(t.user_id, t.subject);
  end if;
  update app.essay_tries set state = p_state, score = case when p_state = 'done' then p_score end,
    result = case when p_state = 'done' then case when c > 0 then p_result || jsonb_build_object('cards', c) else p_result end end, paid = v where id = t.id;
end $$;
revoke all on function app.no_mcq(text), app.card_stop(text), app.pay_cards(uuid, text) from public, anon, authenticated;
revoke all on function public.essay_end(uuid, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.essay_end(uuid, text, numeric, jsonb) to service_role;
