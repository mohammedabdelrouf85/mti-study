-- "مش فاهم؟" on a practice question: the slide that covers it, from the same map as "ليه غلط؟" (app.q_slides), before or after answering.
-- Not while the student has an exam open, or a card quiz that still waits for this question.
create function public.explain(p_q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); m app.q_slides; s text; g jsonb; l app.lessons; begin
  if exists (select 1 from app.exam_tries where user_id = p.id and done_at is null and ends_at > now()) then raise exception 'exam_open'; end if;
  if exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id where z.user_id = p.id and z.done_at is null and i.q_id = p_q and i.choice is null) then raise exception 'not_answered'; end if;
  select subject into s from app.questions where id = p_q;
  select * into m from app.q_slides where q_id = p_q;
  if m.lesson_id is not null and app.may_read_lessons(s) then
    select * into l from app.lessons where id = m.lesson_id;
    select x into g from jsonb_array_elements(l.data -> 'pages') x where x ->> 'pic' = m.pic limit 1;
  end if;
  return jsonb_build_object('page', g, 'lesson', case when g is not null then jsonb_build_object('id', l.id, 'title', l.data -> 'title') end, 'sure', coalesce(m.sure, false));
end $$;
revoke all on function public.explain(text) from public, anon, authenticated;
grant execute on function public.explain(text) to authenticated;
