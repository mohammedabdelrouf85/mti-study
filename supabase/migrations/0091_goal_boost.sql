-- "هدف النهارده": a bigger goal pays more for every part of it, so it is worth aiming high. The size of the goal (the points of
-- its parts, as before) is multiplied: from 50 by 1.2, from 100 by 1.4, from 200 by 1.6, from 350 by 2. The limit of 150 a day
-- goes away. No goal pays less than before. Points already paid stay; a goal that is still open pays the new number.

-- [from this size, percent of it that is paid]
create function app.goal_tiers() returns jsonb language sql immutable set search_path = '' as $$ select '[[0, 100], [50, 120], [100, 140], [200, 160], [350, 200]]'::jsonb $$;

create or replace function app.goal_pts(g app.goals) returns int language sql immutable set search_path = '' as $$
  with b as (select floor(sum((to_jsonb(g) ->> k)::numeric * v::numeric))::int n from jsonb_each_text(app.goal_rates()) r(k, v))
  select b.n * (select max((t ->> 1)::int) from jsonb_array_elements(app.goal_tiers()) x(t) where (t ->> 0)::int <= b.n) / 100 from b $$;
-- the most one day can give: the biggest goal that can be set
create or replace function app.goal_cap() returns int language sql immutable set search_path = '' as $$ select 1550 $$;

do $$ declare a text := pg_get_functiondef('app.goal_json(uuid)'::regprocedure); b text; begin
  b := replace(a, '''cap'', app.goal_cap(),', '''cap'', app.goal_cap(), ''tiers'', app.goal_tiers(),'); if a = b then raise exception 'goal_json'; end if; execute b; end $$;

revoke all on all functions in schema app from public, anon, authenticated;
