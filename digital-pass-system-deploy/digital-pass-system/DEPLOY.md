# Deploy to Vercel + Supabase (step by step)

You need: a GitHub account, a Vercel account (free), and your Supabase project already set up
(both migrations run, pg_cron enabled — see RUN_AND_TEST.md steps 2–3).

## 1. Put the code on GitHub
```bash
cd digital-pass-system
git init
git add .
git commit -m "Digital pass system"
git branch -M main
# create an EMPTY repo on github.com (private is fine), then:
git remote add origin https://github.com/YOUR_USER/digital-pass-system.git
git push -u origin main
```
`.env.local` is git-ignored, so your secrets are not uploaded. Check that before pushing.

## 2. Import into Vercel
1. vercel.com -> **Add New -> Project** -> pick the GitHub repo -> **Import**.
2. Framework is detected as **Next.js**. Leave Build/Output settings as they are.
3. Open **Environment Variables** and add all five (Production, Preview, Development):

| Name | Value |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Supabase Project URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase anon public key |
| SUPABASE_SERVICE_ROLE_KEY | Supabase service_role key (secret) |
| PASS_TOKEN_SECRET | the SAME secret stored in `private.app_secrets` |
| NEXT_PUBLIC_APP_URL | leave blank for now, set in step 3 |

4. Click **Deploy**. Wait for "Congratulations". Copy the URL, e.g. `https://digital-pass-system.vercel.app`.

## 3. Set the app URL
1. Vercel -> Project -> **Settings -> Environment Variables** -> set `NEXT_PUBLIC_APP_URL` to your URL
   (no trailing slash).
2. **Deployments -> latest -> ... -> Redeploy** so the new value is used (pass links and WhatsApp messages use it).

## 4. Tell Supabase about the live URL
Supabase -> **Authentication -> URL Configuration**:
- **Site URL**: `https://YOUR-APP.vercel.app`
- **Redirect URLs**: add `https://YOUR-APP.vercel.app/auth/callback`
  (keep `http://localhost:3000/auth/callback` if you still develop locally).

Without this, sign-up confirmation and password-reset emails send people to the wrong place.

## 5. Production settings in Supabase
- **Authentication -> Providers -> Email**: turn "Confirm email" back ON for real users.
- **Authentication -> SMTP Settings**: the built-in mailer is limited to a few emails per hour.
  Add your own SMTP (Resend, Brevo, Gmail SMTP, etc.) before real use.
- **Database -> Extensions**: `pg_cron` ON. Confirm the daily job exists:
  ```sql
  select jobname, schedule from cron.job;   -- expect: daily-pass-generation | 30 18 * * *
  ```
- Create the first Super Admin on the live site, then run once in the SQL Editor:
  ```sql
  update profiles set role = 'super_admin' where email = 'you@example.com';
  ```

## 6. Verify the live site (5-minute check)
1. Open `https://YOUR-APP.vercel.app` -> login page loads.
2. Register -> log in -> create event -> add a family -> open its pass link on your phone.
3. Phone: log in as a volunteer -> Scanner -> allow the camera -> scan the QR -> confirm entry.
   (Camera works because Vercel serves HTTPS.)
4. Organizer -> Attendance -> download PDF / Excel / CSV.

## 7. Optional: custom domain
Vercel -> Settings -> **Domains** -> add your domain and follow the DNS instructions. Then update
`NEXT_PUBLIC_APP_URL` and the two Supabase URLs from step 4 to the new domain, and redeploy.

## 8. Updating later
```bash
git add . && git commit -m "change" && git push
```
Vercel redeploys automatically. Database changes go in a new migration file, run in the Supabase SQL Editor.

## Troubleshooting
- **Build fails on `npm install`**: make sure `.npmrc` (contains `legacy-peer-deps=true`) was committed.
- **Build fails: missing env var**: all five variables must be set, then redeploy.
- **Emails link to localhost**: Supabase Site URL / Redirect URLs not updated (step 4).
- **QR says Invalid**: `PASS_TOKEN_SECRET` on Vercel differs from the value in `private.app_secrets`.
- **Pass links show the wrong domain**: `NEXT_PUBLIC_APP_URL` not set or not redeployed.
- **Runtime errors**: Vercel -> Project -> **Logs**.

## Security reminders
- Never put `SUPABASE_SERVICE_ROLE_KEY` or `PASS_TOKEN_SECRET` in any `NEXT_PUBLIC_` variable.
- Don't change `PASS_TOKEN_SECRET` after passes exist: existing QR codes would stop validating.
- The built-in rate limiter is per server instance; for heavy public traffic enable Vercel Firewall rate limits.
