-- The student's major. It only picks what the home page opens on: every major stays open to everyone.
alter table app.profiles add column major text check (major in ('mis', 'acc'));   -- null: has not chosen

create function public.set_major(p_major text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_major is null or p_major not in ('mis', 'acc') then raise exception 'bad_major'; end if;
  update app.profiles set major = p_major where id = p.id;
end $$;

create function public.my_major() returns text language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return p.major;
end $$;

revoke all on function public.set_major(text), public.my_major() from public, anon, authenticated;
grant execute on function public.set_major(text), public.my_major() to authenticated;
