-- The honour board by study time: the same lists as the points ranking (the whole site, each major, each subject; day, week, month, all),
-- ordered by real study instead of points. It counts app.study.counted, as the streak does: seconds with real work seen by the server,
-- nothing while idle, at most 10 hours a day. Kept since 0009. Nothing is stored or changed here.
create function public.study_board(p_span text, p_scope text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); d date := (app.span_start(p_span) at time zone 'Africa/Cairo')::date; begin
  return (
    with x as (
      select user_id, sum(counted)::int secs, (count(distinct day) filter (where counted > 0))::int n from app.study
      where day >= d and case when p_scope is null then true when p_scope in ('mis', 'acc') then app.major_of(subject) = p_scope else subject = p_scope end
      group by user_id),
    s as (select f.id, app.shown(f.id, f.username, f.name_state, p.id) username, coalesce(x.secs, 0) secs, coalesce(x.n, 0) n from app.profiles f left join x on x.user_id = f.id),
    r as (select *, row_number() over (order by secs desc, username) r from s)
    select jsonb_build_object(
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', username, 'secs', secs, 'n', n, 'me', id = p.id) order by r), '[]') from r where r <= 50 and secs >= 60),
      'me', (select jsonb_build_object('r', r, 'secs', secs) from r where id = p.id), 'people', (select count(*) from r)));
end $$;
revoke all on function public.study_board(text, text) from public, anon, authenticated;
grant execute on function public.study_board(text, text) to authenticated;
