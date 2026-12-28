-- Who the support popup appeared to, and whether they closed it (asked by Raouf 2026-12-28). For the admin's analysis page only.
-- Nothing about paying is kept. The row goes with the account.
create table app.support_seen (user_id uuid primary key references app.profiles on delete cascade, shown_at timestamptz, closed_at timestamptz);
alter table app.support_seen enable row level security;
revoke all on app.support_seen from public, anon, authenticated;
-- who had it before today: the account says it appeared, not when, and not whether it was closed. shown_at stays empty for them
insert into app.support_seen (user_id) select p.id from app.profiles p join auth.users u on u.id = p.id where u.raw_user_meta_data->>'donate_seen' = 'true';

-- called by the popup that opened by itself: once as it appears, once as it is closed
create function public.support_seen(p_closed boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  insert into app.support_seen as s (user_id, shown_at, closed_at) values (p.id, now(), case when p_closed then now() end)
    on conflict (user_id) do update set closed_at = now() where p_closed and s.closed_at is null and s.shown_at is not null;
end $$;

create function public.admin_support_seen() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p.role <> 'admin' then raise exception 'not_admin'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('u', f.username, 'shown', s.shown_at, 'closed', s.closed_at) order by s.shown_at desc nulls last, f.username), '[]')
    from app.support_seen s join app.profiles f on f.id = s.user_id where f.role = 'student');
end $$;
revoke all on function public.support_seen(boolean), public.admin_support_seen() from public, anon, authenticated;
grant execute on function public.support_seen(boolean), public.admin_support_seen() to authenticated;
