-- The easy explanations in every subject. What the class really misses comes first, with its share of wrong answers, still only from 8 wrong answers by 3 students.
-- The other prepared topics follow without any number (pct is null), so the page never claims what the answers do not show.
create or replace function public.easy_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return (with miss as (select p.id, coalesce(sum(a.asks), 0)::int asks, coalesce(sum(a.misses), 0)::int misses, (count(distinct a.user_id) filter (where a.misses > 0))::int n, coalesce(sum(a.misses) filter (where a.user_id = me.id), 0)::int mine
      from app.parts p join app.easy e on e.part = p.id left join lateral unnest(p.qs) q on true
        left join (app.attempts a join app.profiles w on w.id = a.user_id and (w.role = 'student' or w.id = me.id)) on a.q_id = q and a.asks > 0
      where p.subject = p_subject group by p.id),
    seen as (select m.*, m.misses >= 8 and m.n >= 3 sure from miss m)
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', p.title, 'pct', case when m.sure then round(100.0 * m.misses / m.asks) end, 'mine', m.mine, 'data', e.data,
        'votes', (select coalesce(jsonb_object_agg(v.what, v.rate), '{}') from app.easy_votes v where v.user_id = me.id and v.part = m.id))
      order by m.sure desc, case when m.sure then m.misses end desc, (e.data ->> 'o')::int, p.ord), '[]')
    from seen m join app.parts p on p.id = m.id join app.easy e on e.part = m.id);
end $$;
