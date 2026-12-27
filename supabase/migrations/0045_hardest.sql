-- Asked by the owner: in every subject, a box with the 10 questions the class gets wrong most, renewed every day (Cairo).
-- A question counts only when 3 students or more got it wrong, so nobody can be recognised in it. Only ids and a share leave the server, never an answer.
create table if not exists app.hardest (subject text primary key, day date not null, list jsonb not null);
alter table app.hardest enable row level security;
revoke all on app.hardest from public, anon, authenticated;

-- The first visit of the day fixes the list for everyone until midnight. While it has fewer than 10, it is counted again each time.
create or replace function public.hardest(p_subject text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); d date := app.today(); l jsonb; begin
  select h.list into l from app.hardest h where h.subject = p_subject and h.day = d;
  if l is not null and jsonb_array_length(l) = 10 then return l; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'pct', x.pct) order by x.misses desc, x.pct desc, x.ord), '[]') into l
    from (select q.id, q.ord, sum(a.misses) misses, round(100.0 * sum(a.misses) / sum(a.asks))::int pct
      from app.questions q join app.attempts a on a.q_id = q.id and a.asks > 0 join app.profiles w on w.id = a.user_id and w.role = 'student'
      where q.subject = p_subject group by q.id having count(*) filter (where a.misses > 0) >= 3
      order by 3 desc, 4 desc, 2 limit 10) x;
  if l <> '[]' then
    insert into app.hardest (subject, day, list) values (p_subject, d, l) on conflict (subject) do update set day = excluded.day, list = excluded.list;
  end if;
  return l;
end $$;
revoke all on function public.hardest(text) from public, anon, authenticated;
grant execute on function public.hardest(text) to authenticated;
