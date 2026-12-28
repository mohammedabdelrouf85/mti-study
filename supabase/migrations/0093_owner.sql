-- The owner of the site: one account, shown with a crown beside its name. Kept on the account, not on the name,
-- so a new name keeps the crown and whoever takes the old one does not get it.
alter table app.profiles add column owner boolean not null default false;
create unique index profiles_one_owner on app.profiles (owner) where owner;
update app.profiles set owner = true where username = 'raouf' and role = 'admin';

-- the pictures of the names on the screen, and under the crown which of those names is the owner
create or replace function public.pictures(p_names text[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return coalesce((select jsonb_object_agg(v.n, x.pic)
    from (select id, username, name_state, coalesce(pic, case gender when 'm' then 'b2' when 'f' then 'g1' end) pic from app.profiles) x
    cross join lateral (values (app.shown(x.id, x.username, x.name_state, p.id)), (case when p.role = 'admin' then x.username end)) v(n)
    where x.pic is not null and v.n = any (p_names[1:500])), '{}'::jsonb)
  || coalesce((select jsonb_build_object(U&'\+01F451', v.n) from app.profiles x
    cross join lateral (values (app.shown(x.id, x.username, x.name_state, p.id)), (case when p.role = 'admin' then x.username end)) v(n)
    where x.owner and v.n = any (p_names[1:500]) limit 1), '{}'::jsonb);
end $$;
