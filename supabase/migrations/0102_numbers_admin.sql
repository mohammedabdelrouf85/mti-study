-- Nothing of the analysis is for the students any more (Raouf, 2026-12-31), so the totals of the whole site (0077) are for the admin only too.
do $$ declare a text := pg_get_functiondef('public.site_stats()'::regprocedure); b text; begin
  b := replace(a, 'perform app.me();', 'perform app.need_admin();'); if a = b then raise exception 'site_stats'; end if; execute b;
end $$;
