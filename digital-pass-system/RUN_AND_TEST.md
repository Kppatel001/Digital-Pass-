# Run and test — all commands

Requirements: Node.js 20+ (22 recommended), npm, a free Supabase account. For the SQL tests only: PostgreSQL 14+ client and server.

## 1. Install
```bash
unzip digital-pass-system.zip -d digital-pass-system
cd digital-pass-system
npm install --legacy-peer-deps
```

## 2. Supabase project (one time, in the Supabase dashboard)
1. New project -> note the Project URL, anon/publishable key, and service_role key (Project Settings -> API).
2. Database -> Extensions -> enable `pg_cron`.
3. SQL Editor -> paste and run `supabase/migrations/0001_schema.sql`, then `supabase/migrations/0002_security_and_functions.sql`.
4. Authentication -> URL Configuration -> add `http://localhost:3000/auth/callback` (and your Vercel URL later) as Redirect URLs.
   For quick local testing you may turn off "Confirm email" under Authentication -> Providers -> Email.

## 3. Secrets
```bash
cp .env.example .env.local
openssl rand -base64 48        # copy the output
```
Edit `.env.local`: set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, PASS_TOKEN_SECRET (the value you just generated), NEXT_PUBLIC_APP_URL=http://localhost:3000

Store the SAME secret in the database (SQL Editor):
```sql
insert into private.app_secrets(name, value) values ('pass_token_secret', 'PASTE_THE_SAME_SECRET');
```

## 4. Run
```bash
npm run dev          # http://localhost:3000
```
Production mode locally:
```bash
npm run build && npm start
```

## 5. Create the first Super Admin
Register at http://localhost:3000/register, then in the SQL Editor:
```sql
update profiles set role = 'super_admin' where email = 'you@example.com';
```

## 6. Automated tests
```bash
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm test             # unit tests (tokens, links, IST rollover, attendance maths)
```
SQL integration tests (idempotent daily passes, expiry, permissions, RLS, duplicate + concurrent scans).
Use a SCRATCH database only: it drops and recreates the `public` schema.
```bash
createdb dpm_test
PGHOST=localhost PGPORT=5432 PGUSER=postgres PGDATABASE=dpm_test npm run test:db
```
Expected last line: `ALL DB TESTS PASSED`. (The script stubs Supabase's auth schema, so it needs a plain Postgres, not your Supabase DB.)

## 7. Manual test walkthrough (the 17 workflows)
1. /register -> create an organizer, log in.
2. Events -> Create event (use a 3-day range that includes today).
3. Event -> Add participants -> Individual, save.
4. Add participants -> Family / Group (leader + 4 members), save.
5. Event -> Manage participants: each row has View pass, WhatsApp, Copy link. Open a pass and Download PDF.
6. Volunteers -> add a volunteer, then Event -> Volunteers -> Assign.
7. Log out; log in as the volunteer (use a phone or a second browser).
8. Scanner -> select event -> Start camera and scan the group QR (open the pass link on another screen), or type the Pass ID.
9. Tick only present members -> Confirm entry. Absent members stay "Not entered".
10. Scan the same QR again: entered members show "Entered" and are not counted twice. "Select all remaining" finishes the rest.
11. Check tomorrow's and yesterday's passes: scanning shows "Upcoming pass" / "Expired pass".
12. Log in as the organizer -> Event -> Attendance: filter by date, search, and download PDF / Excel / CSV.
13. Log in as a different organizer: events and participants of the first one are not visible.
14. Scheduled job: in the SQL Editor run `select * from cron.job;` to confirm `daily-pass-generation`, and `select public.generate_daily_passes(null);` (second run returns 0).

## 8. Deploy to Vercel
```bash
npm i -g vercel
vercel                  # link the project
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
vercel env add SUPABASE_SERVICE_ROLE_KEY
vercel env add PASS_TOKEN_SECRET
vercel env add NEXT_PUBLIC_APP_URL      # your https://...vercel.app URL
vercel --prod
```
Then add `https://YOUR-APP.vercel.app/auth/callback` to Supabase Redirect URLs.
