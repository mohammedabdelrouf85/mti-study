-- The search on the friends page: students whose site name holds these letters, the ones that start with them first.
-- By the name that the page shows, and nothing else: no phone, no email, and a name still under review is not found by its real letters.
-- s: what is between the two, as on the profile (yes, sent, got, no, or null)
create function public.friend_search(p_q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); q text := lower(btrim(coalesce(p_q, ''))); begin
  if char_length(q) not between 2 and 30 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('u', u, 's', app.friend_state(p.id, id)) order by at > 1, u), '[]')
    from (select x.id, n.u, position(q in lower(n.u)) at from app.profiles x cross join lateral (select app.shown(x.id, x.username, x.name_state, p.id) u) n
      where x.id <> p.id and position(q in lower(n.u)) > 0 order by position(q in lower(n.u)) > 1, n.u limit 8) z);
end $$;
revoke all on function public.friend_search(text) from public, anon, authenticated;
grant execute on function public.friend_search(text) to authenticated;
