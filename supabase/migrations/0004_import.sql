-- an admin can load or update the content of a subject from a prepared file
create function public.admin_import(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'subject'; begin
  perform app.need_admin();
  if s is null or s !~ '^[a-z0-9_]{2,20}$' then raise exception 'bad_subject'; end if;
  insert into app.subjects (key, extra) values (s, coalesce(p -> 'extra', '{}'))
    on conflict (key) do update set extra = coalesce(p -> 'extra', app.subjects.extra), version = app.subjects.version + 1;
  insert into app.cards (id, subject, ord, imp, topic, data)
    select x.id, s, x.ord, x.imp, x.topic, x.data from jsonb_to_recordset(coalesce(p -> 'cards', '[]')) x(id text, ord int, imp smallint, topic text, data jsonb)
    on conflict (id) do update set ord = excluded.ord, imp = excluded.imp, topic = excluded.topic, data = excluded.data where app.cards.subject = s;
  insert into app.questions (id, subject, ord, imp, topic, data, ans, why)
    select x.id, s, x.ord, x.imp, x.topic, x.data, x.ans, x.why from jsonb_to_recordset(coalesce(p -> 'questions', '[]')) x(id text, ord int, imp smallint, topic text, data jsonb, ans smallint, why text)
    on conflict (id) do update set ord = excluded.ord, imp = excluded.imp, topic = excluded.topic, data = excluded.data, ans = excluded.ans, why = excluded.why where app.questions.subject = s;
  insert into app.card_links (card_id, q_id, rank)
    select x.card_id, x.q_id, x.rank from jsonb_to_recordset(coalesce(p -> 'links', '[]')) x(card_id text, q_id text, rank smallint)
    on conflict (card_id, q_id) do update set rank = excluded.rank;
  return jsonb_build_object('cards', (select count(*) from app.cards where subject = s), 'questions', (select count(*) from app.questions where subject = s), 'links', (select count(*) from app.card_links));
end $$;
revoke all on function public.admin_import(jsonb) from public, anon, authenticated;
grant execute on function public.admin_import(jsonb) to authenticated;
