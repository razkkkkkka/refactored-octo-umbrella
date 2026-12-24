# Deployment

Vercel runs the application, Supabase holds the database and accounts, both in Tokyo. **Status, 24 Dec 2026: steps 1 and 2 are done; the owner does steps 3 to 7.** The repository is public: project references, passwords and keys belong in the two dashboards, never here.

## First deployment: a preview for the owner

Sign-up is by invitation only and there is no email sender yet. The first account is made in the Supabase dashboard.

| | Step | Who |
|---|---|---|
| 1 | Bring the deployment changes to `main`, which Vercel deploys | Claude, after approval |
| 2 | Apply `supabase/migrations` in order to the hosted project. Then make the versions recorded in `supabase_migrations.schema_migrations` equal the file names, so that the Supabase CLI recognizes them later. From here on migrations are never edited | Claude, after approval |
| 3 | Supabase: switch the Data API off. Authentication: switch off public sign-ups, switch on visitor address forwarding (Rate Limits) | Owner |
| 4 | Supabase, SQL Editor: run `supabase/first-deployment.sql` with the project's reference and pooler host filled in | Owner |
| 5 | Vercel: import the repository, **Root Directory `apps/web`**, enter the settings below, deploy | Owner |
| 6 | Compare the address Vercel gives with `APP_URL`. If it differs, correct `APP_URL` and redeploy. Set the same address as Site URL in Supabase, Authentication | Owner |
| 7 | Supabase, Authentication, Users: add a user with "auto confirm" | Owner |
| 8 | Open `/api/health`: `{"status":"ok"}` means the application reaches the database over a verified, encrypted connection. Then sign in and create a clinic | Both |

Switching off public sign-ups in Supabase (step 3) also closes sign-up to people holding an invitation. Switch it on again together with an email sender.

## Settings in Vercel

| Name | Value |
|---|---|
| `APP_URL` | The public address, `https://…`, without a path |
| `CLINIC_DATABASE_URL`, `PLATFORM_DATABASE_URL` | The two results of `supabase/first-deployment.sql` |
| `SUPABASE_URL` | `https://PROJECT_REF.supabase.co` |
| `SUPABASE_SECRET_KEY` | Supabase, Project Settings, API Keys, the key starting with `sb_secret_` |
| `SMTP_URL` | The mail server. Without one, `smtp://127.0.0.1:1`: invitations then say that the email could not be sent |
| `EMAIL_FROM` | The sender's address |
| `SIGN_UP` | `invitation` |

Set them for Production only. Preview deployments of other branches would otherwise work on the same data.

`apps/web/vercel.json` puts the server next to the database (`hnd1`, Tokyo). Vercel's own default is the United States.

## Missing in this preview

- Email: no invitations, confirmations or password resets. Needs a sender with a domain, and `supabase/templates` in the dashboard.
- Security headers, the application's own rate limits and error monitoring (increment 1.8). **No real customer data before then.**
- Vercel's free plan is for non-commercial use, so the pilot needs a paid one. Supabase's free plan has no backups and pauses unused projects.

## Taking it back

Deleting the Vercel project removes the public address and leaves the code and the database as they are. Running `supabase/first-deployment.sql` again replaces both database passwords, which locks out the old ones within seconds; Vercel then needs the new ones and a redeploy.
