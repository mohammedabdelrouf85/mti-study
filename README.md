# MTI-Study

React + Vite front end, Supabase back end (project `gotnydgzqqpsbdugrhlr`, free plan).

- `npm install`, then `npm run dev`. `npm run build` makes `dist/` for hosting. `npm run build:one` makes one file that opens with a double click.
- `supabase/migrations/`: tables live in the private schema `app`. The browser can only call the functions in `0002_api.sql` and `0004_import.sql`, and answers never leave the database before the student answers.
- `supabase/functions/signup`: makes accounts from a username.
- `supabase/functions/reset`: a forgotten password. The username and the recovery code that the student keeps set a new one.
- `scripts/seed.cjs`: prepares course content for `admin_import`. Its output holds the answers, so it is not in git.
- `scripts/test_db.cjs`: rules and attack tests. Needs a local Postgres with `scripts/local_supabase.sql`, the migrations (not `0003`) and the content loaded.
- Animated explanations: `src/show.jsx` (player), `src/scene.js` (drawing), `0028_shows.sql` (schema `media`, same lock as the lessons), `scripts/test_shows.cjs`. The scenes and voices are course content, so they are not in git.
- `.env` holds the address and the publishable key only. Both are public by design. Never add a secret key here.
- Opening screen: `public/splash.js`, a plain file that runs before the site. It has its own colours for every look, so a new look in `src/looks.jsx` needs a line there too.
