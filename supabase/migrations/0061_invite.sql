-- A personal invite link for each student (who brought whom), and the optional question "how did you hear about us?".
-- Both are read by the admin only. A student gets their own code and nothing about who used it.
create table app.arrivals (
  user_id uuid primary key references app.profiles (id) on delete cascade,
  code text unique,                                                   -- this student's invite code, made when first asked for
  invited_by uuid references app.profiles (id) on delete set null,
  invited_at timestamptz,
  source text check (source in ('friend', 'whatsapp', 'tiktok', 'instagram', 'facebook', 'other', 'skip')),   -- skip: shown, not answered
  note text,
  source_at timestamptz
);
create index on app.arrivals (invited_by);
alter table app.arrivals enable row level security;
revoke all on app.arrivals from public, anon, authenticated;

create function public.my_invite() returns text language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); c text; begin
  insert into app.arrivals as a (user_id, code) values (p.id, substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
    on conflict (user_id) do update set code = coalesce(a.code, excluded.code) returning a.code into c;
  return c;
end $$;

-- only an account made in the last day counts as brought by the link, never oneself, and the first link wins
create function public.claim_invite(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); v uuid; begin
  if p.created_at < now() - interval '1 day' then return; end if;
  select user_id into v from app.arrivals where code = lower(p_code);
  if v is null or v = p.id then return; end if;
  insert into app.arrivals as a (user_id, invited_by, invited_at) values (p.id, v, now())
    on conflict (user_id) do update set invited_by = excluded.invited_by, invited_at = excluded.invited_at where a.invited_at is null;
end $$;

create function public.source_ask() returns boolean language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return not exists (select 1 from app.arrivals where user_id = p.id and source is not null);
end $$;

-- 'skip' is written when the question is shown, so it comes once. An answer replaces it and is never replaced by it
create function public.source_answer(p_source text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_source is null or p_source not in ('friend', 'whatsapp', 'tiktok', 'instagram', 'facebook', 'other', 'skip') then raise exception 'bad_source'; end if;
  insert into app.arrivals as a (user_id, source, note, source_at) values (p.id, p_source, case when p_source = 'other' then nullif(left(btrim(p_note), 200), '') end, now())
    on conflict (user_id) do update set source = excluded.source, note = excluded.note, source_at = now() where excluded.source <> 'skip' or a.source is null;
end $$;

create function public.admin_invites() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with s as (select a.*, w.username from app.arrivals a join app.profiles w on w.id = a.user_id and w.role = 'student')
    select jsonb_build_object(
      'sources', (select coalesce(jsonb_object_agg(source, n), '{}') from (select source, count(*) n from s where source is not null group by source) x),
      'notes', (select coalesce(jsonb_agg(jsonb_build_object('u', username, 'note', note) order by source_at desc), '[]') from s where note is not null),
      'invited', (select count(*) from s where invited_by is not null),
      'who', (select coalesce(jsonb_agg(jsonb_build_object('u', u, 'list', list) order by n desc, u), '[]') from (
        select i.username u, count(*) n, jsonb_agg(jsonb_build_object('u', s.username, 'at', s.invited_at) order by s.invited_at desc) list
          from s join app.profiles i on i.id = s.invited_by group by i.id) y)));
end $$;

do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''arrivals'', (select jsonb_agg(to_jsonb(x)) from app.arrivals x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on function public.my_invite(), public.claim_invite(text), public.source_ask(), public.source_answer(text, text), public.admin_invites() from public, anon, authenticated;
grant execute on function public.my_invite(), public.claim_invite(text), public.source_ask(), public.source_answer(text, text), public.admin_invites() to authenticated;
