-- The review of student texts (0074) refused ordinary words of study: "اقسام" and "political risk" as politics, "تجاهل" and "garbage collection" as insults,
-- "at 10 pm" and "what's" as accounts, "وضعت" as negative. Now it reads the phrases of study in app.phrases (k = study) as plain words,
-- and never cuts a word that the lists know as clean into pieces. The lists themselves are private and are changed beside this file.
alter table app.phrases drop constraint phrases_k_check;
alter table app.phrases add constraint phrases_k_check check (k in ('good', 'soft', 'care', 'sad', 'contact', 'lewd', 'insult', 'dating', 'politics', 'neg', 'clear', 'study'));

-- p_plain: also lets out clean words that do not encourage (comments, questions). Without it they wait for an admin
create or replace function app.text_check(p_text text, p_plain boolean default false, out verdict text, out reason text, out hit text) language plpgsql stable security definer set search_path = '' as $$
declare t text := app.text_plain(p_text); s text; q text; ws text[]; more text[]; known int; un text[]; mash int; r record; k1 text; q0 text; j text; many boolean; study text; begin
  verdict := 'no';
  -- laughing is not a word. A letter pressed for long is written once
  t := regexp_replace(t, '(ه{3,}|(ha){2,}h?|(خ){4,}|lo+l)', ' ', 'g');
  s := regexp_replace(t, '(.)\1{2,}', '\1', 'g');
  -- words of study that look like refused ones ("political risk", "garbage collection") are read as one plain word
  select string_agg(re, '|') into study from app.phrases where k = 'study';
  if study is not null and s ~ study then
    j := regexp_replace(s, '(?<![a-z0-9\u0621-\u064a])(' || study || ')(?![a-z0-9\u0621-\u064a])', ' كده ', 'g');
    if j <> s then s := j; else study := null; end if;
  else study := null; end if;
  -- the words, with one space around each
  q := ' ' || btrim(regexp_replace(s, '[^a-z0-9\u0621-\u064a]+', ' ', 'g')) || ' ';
  ws := array_remove(string_to_array(btrim(q), ' '), '');
  -- hidden words: letters with dots or spaces between them, and numbers in the place of letters
  more := array_remove(string_to_array(regexp_replace(regexp_replace(regexp_replace(s, '(?<=[a-z])[''’‘](s|ll|re|ve|d|m|t)(?![a-z0-9])', ' ', 'g'), '(?<=[a-z\u0621-\u064a])[^a-z0-9\u0621-\u064a\s]+(?=[a-z\u0621-\u064a])', '', 'g'), '[^a-z0-9\u0621-\u064a]+', ' ', 'g'), ' '), '')
    || (select coalesce(array_agg(replace(m[1], ' ', '')), '{}') from regexp_matches(q, '(?<= )((?:[a-z\u0621-\u064a] ){3,})', 'g') m)
    || (select coalesce(array_agg(translate(w, '013457@$', 'oieastas')), '{}') from regexp_split_to_table(s, '\s+') w where w ~ '[a-z]' and w ~ '[0-9@$]');

  -- a phone number, a link or an account. Zeros and ones alone are a binary number, and other long rows of numbers wait
  j := regexp_replace(s, '(?<=[0-9])[\s.()_*-]+(?=[0-9])', '', 'g'); many := j ~ '[0-9]{9,}';
  if s ~ '(https?:|www\.|[a-z0-9-]+\.(com|net|org|me|io|eg|co|app|gg|ly|link|info|xyz|tv|live)([^a-z]|$)|@[a-z0-9_.]{3,}|[a-z0-9]@[a-z0-9])'
    or exists (select 1 from regexp_matches(j, '01[0125][0-9]{8}', 'g') m where m[1] ~ '[2-9]')
    or exists (select 1 from regexp_matches(s, '[0-9]{9,}', 'g') m where m[1] ~ '[2-9]' and m[1] !~ '0{6}$')
    or (select count(*) from unnest(ws) w where w = any (array['صفر','زيرو','واحد','اتنين','اثنين','تلاته','ثلاثه','اربعه','خمسه','سته','سبعه','تمانيه','تمنيه','ثمانيه','تسعه','zero','one','two','three','four','five','six','seven','eight','nine'])) >= 6
  then k1 := 'contact'; end if;

  -- a word that the lists know as clean is never cut into pieces
  -- the worst first: someone who may be in danger comes before everything
  for r in select x.k, x.h from (
      select p.k, btrim((regexp_match(q, p.re))[1]) h from (select '(' || y.re || ')' re, y.k from app.phrases y where y.k not in ('good', 'clear', 'neg', 'soft', 'study')) p where q ~ p.re
      union all select d.k, v from unnest(ws || more) v join lateral (select y.k from app.words y where y.k not in ('ok', 'good', 'soft', 'neg') and (y.w = v or (not y.x and y.w in (select app.word_forms(v, false)) and not exists (select 1 from app.words o where o.w = v and o.k in ('ok', 'good', 'soft')))) limit 1) d on true
      union all select 'contact', '' where k1 is not null) x
    order by array_position(array['care', 'lewd', 'contact', 'dating', 'insult', 'politics', 'sad'], x.k) limit 1 loop
    reason := r.k; hit := r.h; return;
  end loop;

  -- "don't be afraid" and "nothing is impossible" are not negative
  q0 := q;
  for r in select y.re from app.phrases y where y.k = 'clear' loop q := regexp_replace(q, r.re, ' ', 'g'); end loop;
  select btrim((regexp_match(q, '(' || y.re || ')'))[1]) into hit from app.phrases y where y.k = 'neg' and q ~ y.re limit 1;
  if hit is null then select v into hit from unnest(array_remove(string_to_array(q, ' '), '')) v where exists (select 1 from app.words y where y.k = 'neg' and (y.w = v or (not y.x and y.w in (select app.word_forms(v, false)) and not exists (select 1 from app.words o where o.w = v and o.k in ('ok', 'good', 'soft'))))) limit 1; end if;
  if hit is not null then reason := 'neg'; return; end if;

  -- no words at all: only the usual cheering signs pass
  if cardinality(ws) = 0 then
    if btrim(regexp_replace(t, '[\s💪🔥👏🎉✨🙏👍🤲🌟💯🥇🏆📚🎓😂😄😊😁🤝⭐!.]+', '', 'g')) = '' and t ~ '[💪🔥👏🎉✨🙏👍🤲🌟💯🥇🏆📚🎓😂😄😊😁🤝⭐]' then verdict := 'ok'; else reason := 'junk'; end if; return;
  end if;

  -- meaningless: words nobody writes, or one word again and again. Letters and numbers of a formula are not that
  select coalesce(array_agg(v), '{}') into un from unnest(ws) v where not (v ~ '^[0-9]{1,4}$' or exists (select 1 from app.words y where y.w in (select app.word_forms(v, true))));
  known := cardinality(ws) - cardinality(un);
  select count(*) into mash from unnest(un) v where v !~ '^[0-9]+$' and not (v ~ '^[a-z][0-9]{0,4}$' and (known > 0 or s ~ '[=+→÷×<>|&{}/]')) and (length(v) not between 2 and 14 or (length(v) >= 4 and ((select count(distinct c) from regexp_split_to_table(v, '') c) <= 2 or (v ~ '^[a-z]+$' and v !~ '[aeiouy]')
    or (select count(*) from generate_series(1, length(v) - 1) i where not exists (select 1 from app.words y where position(substr(v, i, 2) in y.w) > 0)) >= case when length(v) < 6 then 1 else 2 end)));
  if mash * 2 >= cardinality(ws) or (known = 0 and cardinality(ws) > 1 and not q ~ '[a-z]') or (cardinality(ws) >= 5 and (select count(distinct w) from unnest(ws) w) * 3 <= cardinality(ws)) then
    reason := 'junk'; hit := un[1]; return;
  end if;

  -- everything in it is known and it encourages: it can go out. Anything else waits for a person
  verdict := 'wait';
  if cardinality(un) > 0 then reason := 'unknown'; hit := array_to_string(un[1:3], '، '); return; end if;
  if normalize(p_text, NFKC) ~ '[\u00c0-\u05ff\u0700-\u1fff\u2c00-\ufaff💋🍆🍑🔞🖕😘😍💦👅]' then reason := 'unknown'; return; end if;
  select v into hit from unnest(ws) v where exists (select 1 from app.words y where y.k = 'soft' and (y.w = v or (not y.x and y.w in (select app.word_forms(v, false))))) limit 1;
  if hit is null then select btrim((regexp_match(q, '(' || y.re || ')'))[1]) into hit from app.phrases y where y.k = 'soft' and q0 ~ y.re limit 1; end if;
  if hit is not null then reason := 'soft'; return; end if;
  if many then reason := 'soft'; hit := (regexp_match(j, '[0-9]{9,}'))[1]; return; end if;
  if p_plain or study is not null or q <> q0 or exists (select 1 from unnest(ws) v where exists (select 1 from app.words y where y.k = 'good' and (y.w = v or (not y.x and y.w in (select app.word_forms(v, true)))))) or exists (select 1 from app.phrases y where y.k = 'good' and q0 ~ y.re) then verdict := 'ok'; return; end if;
  reason := 'plain';
end $$;
