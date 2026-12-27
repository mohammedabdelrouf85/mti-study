-- A student's own summaries and notes on a subject. Private: each function reads and writes the signed-in student's rows only,
-- and no admin function returns them. Text only and capped (100 notes of 5000 characters), because the free database is small.
-- They go with the account: unlike the study data, nothing of them is kept for the admin (0038).
create table app.student_notes (
  id uuid primary key,   -- made on the device, so a save that is sent again after a lost answer is not a second note
  user_id uuid not null references app.profiles on delete cascade,
  subject text not null references app.subjects,
  title text not null default '' check (char_length(title) <= 80),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on app.student_notes (user_id, subject, updated_at desc);

-- For the friends feature: who a note is shared with. Nothing writes or reads it yet. Whatever does must check that the two are still friends.
create table app.note_shares (
  note_id uuid not null references app.student_notes on delete cascade,
  friend_id uuid not null references app.profiles on delete cascade,
  primary key (note_id, friend_id)
);
create index on app.note_shares (friend_id);

alter table app.student_notes enable row level security;
alter table app.note_shares enable row level security;
revoke all on app.student_notes, app.note_shares from public, anon, authenticated;

create function app.note_json(n app.student_notes) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', n.id, 's', n.subject, 't', n.title, 'b', n.body, 'at', n.updated_at) $$;
revoke all on function app.note_json(app.student_notes) from public, anon, authenticated;

create function public.my_notes(p_subject text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return (select coalesce(jsonb_agg(app.note_json(n) order by n.updated_at desc, n.id), '[]') from app.student_notes n where n.user_id = me.id and (p_subject is null or n.subject = p_subject));
end $$;

-- writes a new note, or the new text of one of mine
create function public.note_save(p_id uuid, p_subject text, p_title text, p_body text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); t text := btrim(coalesce(p_title, ''), E' \t\r\n'); b text := btrim(coalesce(p_body, ''), E' \t\r\n'); n app.student_notes; begin
  if p_id is null or b = '' or char_length(b) > 5000 or char_length(t) > 80 or not exists (select 1 from app.subjects where key = p_subject) then raise exception 'bad_note'; end if;
  perform 1 from app.profiles where id = me.id for update;   -- one save at a time, so the limit holds
  update app.student_notes set title = t, body = b, updated_at = now() where id = p_id and user_id = me.id returning * into n;
  if n.id is null then
    if (select count(*) from app.student_notes where user_id = me.id) >= 100 then raise exception 'note_limit'; end if;
    insert into app.student_notes (id, user_id, subject, title, body) values (p_id, me.id, p_subject, t, b) on conflict (id) do nothing returning * into n;
    if n.id is null then raise exception 'bad_note'; end if;   -- the id is someone else's
  end if;
  return app.note_json(n);
end $$;

create function public.note_delete(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  delete from app.student_notes where id = p_id and user_id = me.id;
end $$;

revoke all on function public.my_notes(text), public.note_save(uuid, text, text, text), public.note_delete(uuid) from public, anon, authenticated;
grant execute on function public.my_notes(text), public.note_save(uuid, text, text, text), public.note_delete(uuid) to authenticated;
