-- Asked by the owner: the final of a subject covers some chapters only, so what the site picks for a student comes from them.
-- A subject with no rows here is covered in full. The page has the same list in src/scope.jsx. The two change together.
-- Undo: delete the rows of the subject, and everything is as before.
create table if not exists app.exam_scope (subject text not null, topic text not null, primary key (subject, topic));
alter table app.exam_scope enable row level security;
revoke all on app.exam_scope from public, anon, authenticated;
insert into app.exam_scope values ('isa', 'uc'), ('isa', 'act'), ('isa', 'seq') on conflict do nothing;

create or replace function app.in_exam(p_subject text, p_topic text) returns boolean language sql stable set search_path = '' as $$
  select not exists (select 1 from app.exam_scope where subject = p_subject) or exists (select 1 from app.exam_scope where subject = p_subject and topic = p_topic) $$;
revoke all on function app.in_exam(text, text) from public, anon, authenticated;

-- the speed game, the challenge between two, the hardest questions and the readiness take from the exam topics only
do $$ declare f text; a text; b text; old text; new text; begin
  for f, old, new in values
    ('public.start_game(text)', 'where q.subject = p_subject and not app.is_tf(q.data)', 'where q.subject = p_subject and app.in_exam(q.subject, q.topic) and not app.is_tf(q.data)'),
    ('public.duel_new(text, text)', 'where q.subject = p_subject and not app.is_tf(q.data)', 'where q.subject = p_subject and app.in_exam(q.subject, q.topic) and not app.is_tf(q.data)'),
    ('public.hardest(text)', 'where q.subject = p_subject group by q.id', 'where q.subject = p_subject and app.in_exam(q.subject, q.topic) group by q.id'),
    ('public.readiness()', 'and a.user_id = p.id and a.asks > 0),', 'and a.user_id = p.id and a.asks > 0 where app.in_exam(q.subject, q.topic)),')
  loop
    a := pg_get_functiondef(f::regprocedure); b := replace(a, old, new); if a = b then raise exception 'exam scope: %', f; end if; execute b;
  end loop;
end $$;

-- the list of the day was counted from the whole course
delete from app.hardest where subject in (select subject from app.exam_scope);
