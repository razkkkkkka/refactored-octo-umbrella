# Handoff: start here in a new session

Written 24 Dec 2026, after increment 1.6. `DEVELOPMENT_PROGRESS.md` is the lasting record; this page is the short version for picking the work up without the earlier conversation.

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

106 unit and database tests and 80 browser tests passed locally on 24 Dec 2026.

**Not deployed anywhere.** The hosted Supabase project is empty; it was inspected and not changed.

## Next: increment 1.7, roles and permission editor

- Creating, renaming and deleting roles, and choosing what each allows. Permission `roles.manage`; the actions `createRole`, `updateRole` and `deleteRole` are listed in `API_SPEC.md`.
- The database already has the tables, policies and rules: the Owner role cannot change, nobody can put a permission into a role that they do not hold for the whole clinic, a role in use cannot be deleted, and the seven starting roles cannot be deleted at all.
- Two cases to think through: a role change affects everyone who has it, including the person editing; and an open invitation carries whatever its role allows when it is accepted.
- Reuse the patterns of 1.6: `packages/domain/src/organization/members.ts` (permission check, explicit filter, version, `Refusal` for undoing), `apps/web/src/features/members`, and `useFormAction` and `useNotice` in `apps/web/src/features/form.tsx`.
- Phones show four items in the bottom bar and it is full. Roles belong inside Team or Settings, or the bar needs its "More" item (DESIGN_SYSTEM, Layout).
- The branch switcher waits for Phase 2, when a screen first depends on a branch.
- Done when allowed and refused cases are tested for every permission.

Then 1.8 audit log, security headers, rate limits and monitoring, 1.9 platform mode. After that Phase 2, which starts the pilot.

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
- Migrations have not reached a shared environment yet, so they may still be edited in place. This ends with the first deployment.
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
