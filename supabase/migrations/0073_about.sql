-- Nationality (Egyptian or not) and study year. Both are optional, and a student who fills them in shows them to every other student on the profile page.
-- They are not copied to app.gone_profiles, so they go for good with the account.
alter table app.profiles add column nationality text check (nationality in ('eg', 'foreign')), add column study_year smallint check (study_year between 1 and 4);   -- null: has not said

-- sets both as given. Null takes the answer back
create function public.set_about(p_nationality text, p_year int) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_nationality is not null and p_nationality not in ('eg', 'foreign') then raise exception 'bad_about'; end if;
  if p_year is not null and p_year not between 1 and 4 then raise exception 'bad_about'; end if;
  update app.profiles set nationality = p_nationality, study_year = p_year where id = p.id;
end $$;

-- the two are on the profile for everyone, and are left out when there is no answer
do $$ declare a text := pg_get_functiondef('public.profile(text)'::regprocedure); b text; begin
  b := replace(a, 'if f.id <> p.id then return o; end if;', 'o := o || jsonb_strip_nulls(jsonb_build_object(''nat'', f.nationality, ''year'', f.study_year));
  if f.id <> p.id then return o; end if;'); if a = b then raise exception 'profile'; end if; execute b;
end $$;

revoke all on function public.set_about(text, int) from public, anon, authenticated;
grant execute on function public.set_about(text, int) to authenticated;
