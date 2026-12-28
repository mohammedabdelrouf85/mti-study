-- The last hour of the profile analysis starts open, as the rest of it does (asked by Raouf 2026-12-28). A student can still hide it.
-- Whoever had hidden the whole analysis is left as is.
alter table app.profiles alter column hour_public set default true;
update app.profiles set hour_public = true where stats_public;
