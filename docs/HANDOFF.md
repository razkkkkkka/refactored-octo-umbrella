# Handoff: start here in a new session

Written 24 Dec 2026, after increment 1.7. `DEVELOPMENT_PROGRESS.md` is the lasting record; this page is the short version for picking the work up without the earlier conversation.

## The product in five lines

A premium, multi-tenant operating system for beauty and aesthetic clinics: bookings, customers, WhatsApp and Instagram conversations with an AI assistant, staff, stock, finance, marketing, automation. Authenticated application only. Pilot in Indonesia, global afterwards. Eight phases; we are in Phase 1, Foundation. Requirements: `PRD.md` and `FEATURES.md`.

## What the owner has decided

1. Indonesia first, then global. Interface in Indonesian by default, English available.
2. All database access goes through our server. Supabase's Data API stays off.
3. Super Admin is an account mode of the same application for the MVP, not a separate application.
4. The visual direction is approved: warm cream, champagne accents, Marcellus titles, Hanken Grotesk text (`design/preview.html`).
5. The Supabase project stays in Tokyo. Singapore was recommended and declined; do not raise it again.
6. The product specification is complete as received, ending in section 7 after "Timestamps".
7. This repository may be public. Never commit secrets, personal data or real customer data.
8. Archiving a branch cancels its open invitations and keeps the roles limited to it, which work again when it is restored.
9. Sign-up by invitation only is built (`SIGN_UP=invitation`) and stays off for now.
10. Nobody can edit a role they have themselves; an owner can edit every role except Owner.
11. Open invitations stay valid when their role changes and give what it allows when accepted.
12. A role can be deleted only when no member has it and no open invitation uses it.

The owner works in small, testable increments, reads replies on a phone, and wants plain, short messages. Trade-offs that change the architecture are explained before they are made.

## What works today

| Increment | Result |
|---|---|
| 1.0, 1.1 | Workspace with enforced layers; tenancy schema with row level security, database roles, activity log |
| 1.2 | Design tokens and components in `packages/ui`; gallery at `/dev/components` when `ENABLE_COMPONENT_GALLERY=1` |
| 1.3 | Sign-up, email confirmation, sign-in, password reset, two-factor, account page |
| 1.4 | Clinic creation, clinic switcher, navigation, clinic home, clinic settings (name) |
| 1.5 | Branches: list, search, add, edit, archive, restore |
| 1.6 | Team: list, invite by email, accept, change roles, suspend, reactivate |
| 1.7 | Roles: list with usage, create, rename, choose permissions, delete |

142 unit and database tests and 90 browser tests passed locally on 24 Dec 2026.

**Not deployed yet, but prepared:** `DEPLOYMENT.md` has the steps and who does each. The owner wants to open the application on an Android tablet. The hosted Supabase project has all eight migrations and no data.

## Next: increment 1.8, audit log, security headers, rate limits, monitoring

- The activity log is already written by database triggers; 1.8 adds its screen for `audit.read` (`listAuditLog` in `API_SPEC.md`). Entries name tables and identifiers, so the screen has to turn them into sentences. Roles and invitations may be gone by then; the entry of their creation or deletion holds the name.
- Rate limits: clinics per account and invitation emails per clinic are the two known gaps.
- Ends with a review against all Phase 1 criteria in `DEVELOPMENT_PROGRESS.md`.
- Phones show four items in the bottom bar and it is full. The activity log belongs inside Settings, or the bar needs its "More" item (DESIGN_SYSTEM, Layout). Mind that `audit.read` can be held without `organization.manage`.
- The branch switcher waits for Phase 2, when a screen first depends on a branch.
- A new permission needs a migration, the list in `packages/domain/src/organization/access.ts` and a label in both message files; `pnpm check` fails if one is missing. Existing Owner roles need it added by that migration too.
- Forms with checkboxes must stop React's form reset before it reaches them; see `keepChoices` in `apps/web/src/features/roles/roles.tsx`.

Then 1.9 platform mode. After that Phase 2, which starts the pilot.

## Setting up a session

```
pnpm install
(dockerd > /tmp/dockerd.log 2>&1 &)     # only in the cloud container, if Docker is not running
pnpm db:start && pnpm env:local
pnpm check
CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm e2e --trace off
```

- `apps/web/.env.local` from before 1.6 lacks `SMTP_URL` and `EMAIL_FROM`. Delete it and run `pnpm env:local` again.
- If sign-up fails with "unexpected" right after starting, the local mail templates are not reachable yet. Wait a few seconds. If it persists, or the folder was moved, run `pnpm db:stop` and `pnpm db:start`.
- The eight migrations up to `20261224000800` are on the hosted project and must not be edited. Changes need a new migration.
- Look at screenshots as well as tests: the sidebar defect in 1.4 passed every test at first.
- When a protection is added, remove it once and check that a test fails.

## Open items

| Item | When |
|---|---|
| Supabase dashboard: Data API off, visitor address forwarding on (Authentication, Rate Limits), email sender and domain, two-factor on, email templates from `supabase/templates` | First deployment |
| Hosting environment: `SMTP_URL` and `EMAIL_FROM` for invitation emails | First deployment |
| Verify per-visitor sign-in limits on the hosted project | First deployment |
| Procedure for people who lose their authenticator | Before the pilot |
| Limits on clinics per account and on invitation emails | 1.8 |
| How a new clinic's owner gets in while sign-up is by invitation only | Before switching it on |
| Lawyer (data protection rules effective 16 January 2027), PSE registration, Meta business verification | Owner, during Phase 1 |
| A real clinic to pilot with (PRD Q7) | Before Phase 2 |
| What "Reviews & Feedback" should contain | Before its phase |
| WhatsApp prices and policies rest on search summaries; check Meta's own pages | Before Phase 3 |
