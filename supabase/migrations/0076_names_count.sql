-- The "names waiting for you" bar counted an admin account that was never reviewed, while the admin page lists students only,
-- so it announced a name that was not there. Count what the page lists.
do $$ declare a text := pg_get_functiondef('public.home_state()'::regprocedure); b text; begin
  b := replace(a, 'from app.profiles where name_state = ''wait''', 'from app.profiles where name_state = ''wait'' and role <> ''admin''');
  if a = b then raise exception 'names'; end if; execute b;
end $$;
