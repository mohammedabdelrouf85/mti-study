-- Asked by the owner: in every subject the topics go from the most missed to the least, also where the answers are still too few for a number.
-- Misses count in the order only from 3 students, so the order never tells what one student got wrong. The rest keep the order they were prepared in.
create or replace function public.easy_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return (with miss as (select p.id, coalesce(sum(a.asks), 0)::int asks, coalesce(sum(a.misses), 0)::int misses, (count(distinct a.user_id) filter (where a.misses > 0))::int n, coalesce(sum(a.misses) filter (where a.user_id = me.id), 0)::int mine
      from app.parts p join app.easy e on e.part = p.id left join lateral unnest(p.qs) q on true
        left join (app.attempts a join app.profiles w on w.id = a.user_id and (w.role = 'student' or w.id = me.id)) on a.q_id = q and a.asks > 0
      where p.subject = p_subject group by p.id),
    seen as (select m.*, m.misses >= 8 and m.n >= 3 sure from miss m)
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', p.title, 'pct', case when m.sure then round(100.0 * m.misses / m.asks) end, 'mine', m.mine, 'data', e.data,
        'votes', (select coalesce(jsonb_object_agg(v.what, v.rate), '{}') from app.easy_votes v where v.user_id = me.id and v.part = m.id))
      order by m.sure desc, case when m.n >= 3 then m.misses else 0 end desc, (e.data ->> 'o')::int, p.ord), '[]')
    from seen m join app.parts p on p.id = m.id join app.easy e on e.part = m.id);
end $$;
