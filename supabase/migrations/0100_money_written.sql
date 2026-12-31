-- Money and Banking is a written exam (Raouf, 2026-12-31): like Finance, no quiz after the cards, and a written question of 5 or more locks in the points of 10 cards.
-- The same list is in src/only.js (NO_MCQ). To switch it back, take 'money' out of both
create or replace function app.no_mcq(p_subject text) returns boolean language sql immutable set search_path = '' as $$ select p_subject = any (array['fin', 'money']) $$;
