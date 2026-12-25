-- Boy or girl: the student chooses it, other students never get it, and the admin sees how many of each.
alter table app.profiles add column gender text check (gender in ('m', 'f'));   -- null: has not said yet

create function public.set_gender(p_gender text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_gender is null or p_gender not in ('m', 'f') then raise exception 'bad_gender'; end if;
  update app.profiles set gender = p_gender where id = p.id;
end $$;

create function public.admin_genders(p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select jsonb_build_object('m', count(*) filter (where gender = 'm'), 'f', count(*) filter (where gender = 'f'), 'none', count(*) filter (where gender is null)) from app.profiles where role = 'student' or p_admins);
end $$;

do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''name'', p.name_state,', '''name'', p.name_state, ''gender'', p.gender,'); if a = b then raise exception 'home'; end if; execute b;
end $$;

revoke all on function public.set_gender(text), public.admin_genders(boolean) from public, anon, authenticated;
grant execute on function public.set_gender(text), public.admin_genders(boolean) to authenticated;
