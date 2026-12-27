-- The bell: a student removes a notice from their own list, marks everything read or unread, and notices go after 7 days.
create table app.notice_gone (
  user_id uuid not null references app.profiles on delete cascade,
  notice_id bigint not null references app.notices on delete cascade,
  primary key (user_id, notice_id)
);
create index on app.notice_gone (notice_id);
alter table app.notice_gone enable row level security;
revoke all on app.notice_gone from public, anon, authenticated;
create or replace function app.notices_of(p_user uuid) returns setof app.notices language sql stable security definer set search_path = '' as $$
  select n.* from app.notices n join app.profiles p on p.id = p_user
  where (n.user_id = p_user or (n.user_id is null and n.at >= p.created_at)) and n.at > now() - interval '7 days'
    and not exists (select 1 from app.notice_gone g where g.user_id = p_user and g.notice_id = n.id) $$;

create function public.notices_hide(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); r app.notices; begin
  select * into r from app.notices_of(p.id) x where x.id = p_id;
  if r.id is not null then
    -- the count of waiting reports is updated in place, so that one has to go for real or it would stay hidden
    if r.kind = 'ticket' and r.user_id = p.id then delete from app.notices where id = r.id;
    else insert into app.notice_gone (user_id, notice_id) values (p.id, r.id) on conflict do nothing; end if;
  end if;
  return app.bell(p.id);
end $$;
-- read is the same watermark as before (notice_seen). Unread puts it back to the start
create function public.notices_mark(p_read boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_read is null then raise exception 'bad_notice'; end if;
  update app.profiles set notice_seen = case when p_read then greatest(notice_seen, coalesce((select max(id) from app.notices_of(p.id)), 0)) else 0 end where id = p.id;
  return app.bell(p.id);
end $$;

create function app.prune_notices() returns void language sql security definer set search_path = '' as $$
  delete from app.notices where at <= now() - interval '7 days' $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('prune_notices', '17 2 * * *', 'select app.prune_notices()'); end if;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.notices_hide(bigint), public.notices_mark(boolean) from public, anon, authenticated;
grant execute on function public.notices_hide(bigint), public.notices_mark(boolean) to authenticated;
