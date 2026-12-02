# Digital Pass Management System

Next.js (App Router) + Supabase (Auth, Postgres, RLS, pg_cron). One QR pass per individual or family/group, one QR per event day, member-level attendance, PDF/Excel/CSV reports.

## How it works
- **QR content**: only an opaque token, `base64url(HMAC-SHA256(PASS_TOKEN_SECRET, daily_pass_id))`. The database stores only `sha256(token)`.
- **Pass links** (`/p/<token>`): signed `<kind><uuid>.<signature>` tokens, rate-limited, `noindex`. The page shows the QR for today's date (or the next/last event day). No names appear in the URL or the QR.
- **Daily passes**: `generate_daily_passes()` creates one pass per holder per event date and is idempotent (partial unique indexes + `ON CONFLICT DO NOTHING`). It runs when participants are registered, when an event is edited, and daily at 00:00 IST via pg_cron.
- **Correctness without the cron job**: `verify_pass` and `confirm_entry` compare the pass date with the current Asia/Kolkata date on every call, so a late or failed job cannot make an old or future QR valid.
- **Check-in**: `confirm_entry` locks the pass row, checks permissions, event/pass status, date and member ownership, then inserts with a unique `(daily_pass_id, participant_id, scan_type)` constraint. Attendance cannot be inserted directly (no RLS insert policy).

## Setup
1. Create a Supabase project. Enable **pg_cron** (Database → Extensions).
2. Apply `supabase/migrations/0001_schema.sql` then `0002_security_and_functions.sql` (SQL editor or `supabase db push`).
3. Generate a secret: `openssl rand -base64 48`. Store it in both places (they must match):
   ```sql
   insert into private.app_secrets(name, value) values ('pass_token_secret', '<secret>');
   ```
   and `PASS_TOKEN_SECRET` in your environment.
4. `cp .env.example .env.local` and fill in the Supabase URL, anon key, service-role key, and `NEXT_PUBLIC_APP_URL`.
5. In Supabase Auth → URL Configuration, add `<APP_URL>/auth/callback` as a redirect URL.
6. Create the first Super Admin (public sign-up can never create one): sign up normally, then run
   ```sql
   update profiles set role = 'super_admin' where email = 'you@example.com';
   ```
7. `npm install --legacy-peer-deps && npm run dev`

## Deploy (Vercel)
Import the repo, set the same environment variables (the service-role key and `PASS_TOKEN_SECRET` as server-only, not `NEXT_PUBLIC_`), deploy. Camera scanning requires HTTPS, which Vercel provides.

## Tests
- `npm test` — unit tests (token/link signing, IST day rollover, attendance maths).
- `npm run test:db` — SQL integration tests (38 checks: idempotent pass generation, expiry/upcoming, permissions, RLS, duplicate prevention, concurrent scans). Point `PGHOST/PGPORT/PGUSER/PGDATABASE` at a **scratch** Postgres; it drops and recreates the `public` schema.

## Known limits
- Rate limiting is in-memory per server instance. For multi-instance traffic use Vercel Firewall or Upstash.
- WhatsApp sharing opens a pre-filled `wa.me` link. Nothing is sent automatically; that would need the WhatsApp Business API.
- The optional event image is not implemented (the `image_url` column exists).
- UI uses plain Tailwind and server actions rather than shadcn/ui and React Hook Form.
