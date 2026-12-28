-- A note that friends read passes the review of the posts (0074), for what has no place here: indecent, dating, insults, politics.
-- It is lighter than app.text_check, because a note is long and full of study words: words that the review does not know, and negative
-- ones ("loss", "failure"), are normal in it, and so are its numbers. A note that is not shared is not read by anyone or anything.
-- Gives the reason, or null when the note can be shared. The word lists stay in app.words and app.phrases.
create function app.note_flag(p text) returns text language plpgsql stable security definer set search_path = '' as $$
declare s text := app.text_plain(p); q text; ws text[]; k text; begin
  if app.has_contact(p) then return 'contact'; end if;
  q := ' ' || btrim(regexp_replace(s, '[^a-z0-9\u0621-\u064a]+', ' ', 'g')) || ' ';
  -- the words, a word with signs between its letters, single letters in a row, and numbers in the place of letters
  select array_agg(distinct x) into ws from (
    select unnest(string_to_array(btrim(q), ' ')) x
    union all select unnest(string_to_array(regexp_replace(regexp_replace(s, '(?<=[a-z\u0621-\u064a])[^a-z0-9\u0621-\u064a\s]+(?=[a-z\u0621-\u064a])', '', 'g'), '[^a-z0-9\u0621-\u064a]+', ' ', 'g'), ' '))
    union all select replace(m[1], ' ', '') from regexp_matches(q, '(?<= )((?:[a-z\u0621-\u064a] ){3,})', 'g') m
    union all select translate(w, '013457@$', 'oieastas') from regexp_split_to_table(s, '\s+') w where w ~ '[a-z]' and w ~ '[0-9@$]') y where x <> '';
  -- a letter pressed for long is written once
  select array_agg(distinct regexp_replace(x, '(.)\1{2,}', '\1', 'g')) into ws from unnest(ws) x;
  -- words of the course that look like a bad one: a word that the lists know as good is never cut into pieces, and these three are study words in a note
  select w.k into k from unnest(ws) v join app.words w on position(w.w in v) > 0
    where w.k in ('care', 'lewd', 'dating', 'insult', 'politics')
      and (w.w = v or (not w.x and v !~ '^(اخرا|[ايتن]?تجاهل.*)$' and not exists (select 1 from app.words o where o.w = v and o.k in ('ok', 'good', 'soft')) and w.w in (select app.word_forms(v, false))))
      and w.w <> all (array['shut', 'garbage', 'political'])
    order by array_position(array['care', 'lewd', 'dating', 'insult', 'politics'], w.k) limit 1;
  if k in ('care', 'lewd') then return k; end if;
  q := replace(q, ' يتبع رييس الجمهوريه ', ' ');   -- the Central Bank, in Money and Banking
  q := regexp_replace(q, ' [وفسه]{0,2}نتعرف (علي|الي) (?!بعض|بنات|ولاد|شباب|بنت |ولد )', ' ', 'g');   -- "we get to know the kinds of ...", as a summary starts
  return coalesce((select y.k from app.phrases y where y.k in ('care', 'lewd', 'contact', 'dating', 'insult', 'politics') and q ~ y.re
    order by array_position(array['care', 'lewd', 'contact', 'dating', 'insult', 'politics'], y.k) limit 1), k);
end $$;

-- the two places where a note reaches friends: when it is shared, and when a shared one is edited. note_contact, note_lewd, ...
create function app.note_ok(p text) returns void language plpgsql stable security definer set search_path = '' as $$
declare r text := app.note_flag(p); begin if r is not null then raise exception '%', 'note_' || r; end if; end $$;

do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.note_save(uuid, text, text, text)'::regprocedure);
  b := replace(a, 'and app.has_contact(t || E''\n'' || b) then raise exception ''note_contact''; end if;', 'then perform app.note_ok(t || E''\n'' || b); end if;'); if a = b then raise exception 'note_save'; end if; execute b;
  a := pg_get_functiondef('public.note_share(uuid, text[])'::regprocedure);
  b := replace(a, 'and app.has_contact(n.title || E''\n'' || n.body) then raise exception ''note_contact''; end if;', 'then perform app.note_ok(n.title || E''\n'' || n.body); end if;'); if a = b then raise exception 'note_share'; end if; execute b;
end $$;
revoke all on function app.note_flag(text), app.note_ok(text) from public, anon, authenticated;
