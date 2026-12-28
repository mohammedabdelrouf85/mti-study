-- Speed. No row of any table is touched, and every answer stays exactly as it was. Test: scripts/test_speed.cjs

-- readiness asked app.in_exam and app.is_tf once for each of the 10,000 questions. The list of exam topics is now read once.
-- Undo: put back "where app.in_exam(q.subject, q.topic)" and app.is_tf(q.data) in these places.
do $$ declare a text := pg_get_functiondef('public.readiness()'::regprocedure); b text := a; old text; new text; begin
  for old, new in values
    ('case when app.is_tf(q.data) then', 'case when q.data ? ''tf'' then'),
    ('where app.in_exam(q.subject, q.topic)', 'where q.subject not in (select subject from app.exam_scope) or (q.subject, q.topic) in (select subject, topic from app.exam_scope)')
  loop
    a := b; b := replace(a, old, new); if a = b then raise exception 'speed: %', old; end if;
  end loop;
  execute b;
end $$;

-- the words "asked for most" (public.hot) are counted again every 10 minutes: each topic was compared with every answer of the week. The same count, 142 ms to 39 ms.
do $$ declare a text := pg_get_functiondef('public.hot()'::regprocedure); b text := a; old text; new text; begin
  for old, new in values
    ('app.parts p join app.attempts a on a.q_id = any(p.qs)', 'app.parts p cross join lateral unnest(p.qs) q(id) join app.attempts a on a.q_id = q.id'),
    ('app.parts p join app.card_states c on c.card_id = any(p.cards)', 'app.parts p cross join lateral unnest(p.cards) q(id) join app.card_states c on c.card_id = q.id')
  loop
    a := b; b := replace(a, old, new); if a = b then raise exception 'speed: %', old; end if;
  end loop;
  execute b;
end $$;

-- Several reading calls in one trip. A page asks for up to ten things as it opens; each one had its own trip, its own permission check
-- and often its own new connection to the database, which costs more than the answer itself. src/api.js puts together what is asked for at the same moment.
-- It runs as the student who calls it, so each function checks the same things as when it is called alone. Only the names below can be asked for.
-- An error of one does not touch the others: its place in the answer has e (the message) and c (the code). Undo: drop the function, the page goes back to single calls by itself.
create or replace function public.many(p_calls jsonb) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r jsonb := '[]'; x jsonb; a jsonb; v jsonb; begin
  if jsonb_typeof(p_calls) is distinct from 'array' or jsonb_array_length(p_calls) > 20 then raise exception 'bad_calls'; end if;
  for x in select value from jsonb_array_elements(p_calls) loop
    a := coalesce(x -> 'a', '{}'); v := null;
    begin
      case x ->> 'f'
        when 'home_state' then v := public.home_state();
        when 'my_code' then v := to_jsonb(public.my_code());
        when 'my_major' then v := to_jsonb(public.my_major());
        when 'hot' then v := public.hot();
        when 'goals' then v := public.goals();
        when 'asks' then v := public.asks();
        when 'duels' then v := public.duels();
        when 'challenges' then v := public.challenges();
        when 'my_moods' then v := public.my_moods();
        when 'exam_ask' then v := to_jsonb(public.exam_ask());
        when 'result_ask' then v := to_jsonb(public.result_ask());
        when 'hour_ask' then v := to_jsonb(public.hour_ask());
        when 'source_ask' then v := to_jsonb(public.source_ask());
        when 'closing_ask' then v := to_jsonb(public.closing_ask());
        when 'readiness' then v := public.readiness();
        when 'board' then v := public.board(a ->> 'p_span', a ->> 'p_scope');
        when 'study_board' then v := public.study_board(a ->> 'p_span', a ->> 'p_scope');
        when 'badges' then v := public.badges(a ->> 'p_name');
        when 'profile' then v := public.profile(a ->> 'p_name');
        when 'pictures' then v := public.pictures(array(select jsonb_array_elements_text(a -> 'p_names')));
        when 'subject_state' then v := public.subject_state(a ->> 'p_subject');
        when 'lesson_list' then v := public.lesson_list(a ->> 'p_subject');
        when 'show_list' then v := public.show_list(a ->> 'p_subject', a ->> 'p_lang');
        when 'parts' then v := public.parts(a ->> 'p_subject');
        when 'easy_list' then v := public.easy_list(a ->> 'p_subject');
        when 'hardest' then v := public.hardest(a ->> 'p_subject');
        when 'my_misses' then v := public.my_misses(a ->> 'p_subject');
        when 'survey_due' then v := to_jsonb(public.survey_due(a ->> 'p_subject'));
        when 'night_sync' then v := public.night_sync(a ->> 'p_subject');
        when 'plan_sync' then v := public.plan_sync(a ->> 'p_subject');
        else raise exception 'bad_calls';
      end case;
      r := r || jsonb_build_array(jsonb_build_object('v', v));
    exception when others then r := r || jsonb_build_array(jsonb_build_object('e', sqlerrm, 'c', sqlstate));
    end;
  end loop;
  return r;
end $$;
revoke all on function public.many(jsonb) from public, anon;
grant execute on function public.many(jsonb) to authenticated;
