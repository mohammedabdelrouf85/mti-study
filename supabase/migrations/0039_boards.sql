-- A ranking of its own for the whole site, for each major and for each subject.
-- p_scope: null is the whole site, 'mis' or 'acc' a major, anything else a subject. A major or a subject counts only the points earned inside it,
-- so time, days in a row and the daily top 10, which belong to no subject, are in the whole site's ranking alone.

create function app.major_of(p_subject text) returns text language sql immutable set search_path = '' as $$ select case when p_subject = 'audit' then 'acc' else 'mis' end $$;
revoke all on function app.major_of(text) from public, anon, authenticated;

drop function public.board(text);
create function public.board(p_span text, p_scope text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (
    with s as (
      select f.id, app.shown(f.id, f.username, f.name_state, p.id) username, null::text avatar,
        case when p_span = 'all' and p_scope is null then f.total else coalesce(x.pts, 0) end pts, coalesce(x.n, 0) n
      from app.profiles f left join (
        select user_id, sum(pts)::int pts, (count(*) filter (where kind not in ('time', 'streak', 'rank')))::int n from app.points
        where p_scope is null and at >= app.span_start(p_span) and (p_span = 'all' or app.in_span(kind)) group by user_id
        union all
        select u.id, sum(i.pts)::int, count(*)::int from app.profiles u cross join lateral app.points_in(u.id, app.span_start(p_span), 'infinity') i
        where p_scope is not null and case when p_scope in ('mis', 'acc') then i.subject is not null and app.major_of(i.subject) = p_scope else i.subject = p_scope end
        group by u.id) x on x.user_id = f.id),
    r as (select *, row_number() over (order by pts desc, username) r from s)
    select jsonb_build_object(
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', username, 'a', avatar, 'pts', pts, 'n', n, 'me', id = p.id) order by r), '[]') from r where r <= 50 and pts > 0),
      'me', (select jsonb_build_object('r', r, 'pts', pts) from r where id = p.id), 'people', (select count(*) from r),
      'bonus', (select jsonb_agg(app.rank_bonus(g) order by g) from generate_series(1, 10) g), 'min', app.rank_min()));
end $$;
revoke all on function public.board(text, text) from public, anon, authenticated;
grant execute on function public.board(text, text) to authenticated;
