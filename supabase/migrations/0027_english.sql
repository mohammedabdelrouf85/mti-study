-- The English version of the course's Arabic texts (explanations, reasons of answers, notices), one row a line.
-- The page sends the Arabic lines that it already has and gets their English back, so nothing that is hidden can be asked for here:
-- a line can only be looked up by its whole text.
create table app.english (
  h uuid primary key,                    -- md5 of the Arabic line
  en text not null check (length(en) between 1 and 4000)
);
alter table app.english enable row level security;
revoke all on app.english from public, anon, authenticated;

create function public.english(p_texts text[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.me();
  if cardinality(p_texts) > 400 then raise exception 'too_many'; end if;
  return (select coalesce(jsonb_object_agg(t, e.en), '{}') from (select distinct t from unnest(p_texts) t where t is not null) x join app.english e on e.h = md5(x.t)::uuid);
end $$;
revoke all on function public.english(text[]) from public, anon, authenticated;
grant execute on function public.english(text[]) to authenticated;
