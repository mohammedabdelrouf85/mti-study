-- For admins only: the topics of each subject from the most missed to the least, what kind is missed inside each (MCQ, true or false, cards),
-- and the five most missed questions of each kind with the names behind them. asks and misses are every answer and card rating counted on the site.
create function public.admin_topics(p_subject text default null, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with
    who as (select id, username u, gone_at is not null gone from app.all_profiles where role = 'student' or p_admins),
    things as (
      select id, subject, topic, case when app.is_tf(data) then 'tf' else 'mcq' end kind, data -> 'q' q, data -> 'code' code, data -> 'o' -> ans::int a from app.questions where p_subject is null or subject = p_subject
      union all select id, subject, topic, case when app.is_tf(data) then 'tf' else 'mcq' end, data -> 'q', data -> 'code', data -> 'o' -> ans::int from app.top_questions where p_subject is null or subject = p_subject
      union all select id, subject, topic, 'cards', data -> 'q' -> 0, null, data -> 'a' -> 0 from app.cards where p_subject is null or subject = p_subject),
    met as (
      select user_id, q_id id, false card, asks, misses from app.all_attempts where asks > 0
      union all select user_id, card_id, true, asks, misses from app.all_card_states),
    m as (select t.subject, t.topic, t.kind, t.id, w.u, w.gone, x.asks, x.misses from met x join who w on w.id = x.user_id join things t on t.id = x.id and (t.kind = 'cards') = x.card),
    per as (select subject, topic, kind, id, sum(asks)::int asks, sum(misses)::int misses, jsonb_agg(jsonb_build_object('u', u, 'n', misses, 'gone', gone) order by misses desc, u) filter (where misses > 0) who from m group by subject, topic, kind, id),
    ranked as (select per.*, row_number() over (partition by subject, topic, kind order by misses desc, id) r from per),
    kinds as (select k.subject, k.topic, k.kind, k.asks, k.misses, k.n,
        (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'q', t.q, 'code', t.code, 'right', t.a, 'misses', r.misses, 'asks', r.asks, 'who', r.who) order by r.r), '[]') from ranked r join things t on t.id = r.id and t.kind = r.kind where r.subject = k.subject and r.topic = k.topic and r.kind = k.kind and r.misses > 0 and r.r <= 5) top
      from (select subject, topic, kind, sum(asks)::int asks, sum(misses)::int misses, count(distinct u) filter (where misses > 0) n from m group by subject, topic, kind) k),
    topics as (select k.subject, k.topic, sum(asks)::int asks, sum(misses)::int misses, jsonb_object_agg(kind, jsonb_build_object('asks', asks, 'misses', misses, 'n', n, 'top', top)) kinds,
        (select count(distinct m.u) from m where m.subject = k.subject and m.topic = k.topic and m.misses > 0) n
      from kinds k group by k.subject, k.topic)
    select coalesce(jsonb_agg(jsonb_build_object('s', t.subject, 't', t.topic, 'name', coalesce(s.extra -> 'topics' ->> t.topic, t.topic), 'asks', t.asks, 'misses', t.misses, 'n', t.n, 'kinds', t.kinds) order by t.misses desc, t.misses::numeric / t.asks desc, t.subject, t.topic), '[]')
    from topics t join app.subjects s on s.key = t.subject where t.misses > 0);
end $$;
revoke all on function public.admin_topics(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_topics(text, boolean) to authenticated;
