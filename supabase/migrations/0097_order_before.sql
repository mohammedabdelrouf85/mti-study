-- The order of the content before a re-ranking, kept so it can go back. Finance was ranked on 2026-12-30 (the ranking itself is content, so it is not in git)
create table app.order_before (kind text, id text, ord int not null, at timestamptz not null default now(), primary key (kind, id));
alter table app.order_before enable row level security;
revoke all on app.order_before from public, anon, authenticated;
