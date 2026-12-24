# Handoff: start here in a new session

Written 24 Dec 2026, after increment 1.5. `DEVELOPMENT_PROGRESS.md` is the lasting record; this page is the short version for picking the work up without the earlier conversation.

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

The owner works in small, testable increments, reads replies on a phone, and wants plain, short messages. Trade-offs that change the architecture are explained before they are made.

## What works today

| Increment | Result |
|---|---|
| 1.0, 1.1 | Workspace with enforced layers; tenancy schema with row level security, database roles, activity log |
| 1.2 | Design tokens and components in `packages/ui`; gallery at `/dev/components` when `ENABLE_COMPONENT_GALLERY=1` |
| 1.3 | Sign-up, email confirmation, sign-in, password reset, two-factor, account page |
| 1.4 | Clinic creation, clinic switcher, navigation, clinic home, clinic settings (name) |
| 1.5 | Branches: list, search, add, edit, archive, restore |

77 unit and database tests and 58 browser tests passed locally on 24 Dec 2026.

**Not deployed anywhere.** The hosted Supabase project is empty; it was inspected and not changed.

## Next: increment 1.6, invitations and members

- Members list, inviting by email, accepting an invitation, changing roles, suspending and reactivating. Permissions `members.read` and `members.manage`; actions are listed in `API_SPEC.md`.
- The database already has the tables, policies and rules: `BC001` protects the last owner, `BC004` is the one answer for every invalid invitation, and nobody can grant more than they have. An invitation stores only the hash of its token.
- Include the invitation-only sign-up switch (PRD, Q3).
- Decide what happens to roles and open invitations limited to a branch when that branch is archived. Today nothing does.
- Reuse the patterns of 1.5: `packages/domain/src/organization/branches.ts` (permission check, explicit filter, `version`), `apps/web/src/features/branches` (side panel, confirmation dialog, `useBranchAction`, which keeps typed text when the server cannot be reached), and `join` in `apps/web/e2e/support.ts`, which can then go through the interface.
- The branch switcher waits for Phase 2, when a screen first depends on a branch.
- Done when escalation attempts are refused through the server, and all five view states are tested at 360 and 1440 px.

Then 1.7 roles editor, 1.8 audit log, security headers, rate limits and monitoring, 1.9 platform mode. After that Phase 2, which starts the pilot.

## Setting up a session

```
pnpm install
(dockerd > /tmp/dockerd.log 2>&1 &)     # only in the cloud container, if Docker is not running
pnpm db:start && pnpm env:local
pnpm check
CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm e2e --trace off
```

- If sign-up fails with "unexpected" right after starting, the local mail templates are not reachable yet. Wait a few seconds. If it persists, or the folder was moved, run `pnpm db:stop` and `pnpm db:start`.
- Migrations have not reached a shared environment yet, so they may still be edited in place. This ends with the first deployment.
- Look at screenshots as well as tests: the sidebar defect in 1.4 passed every test at first.
- When a protection is added, remove it once and check that a test fails.

## Open items

| Item | When |
|---|---|
| Supabase dashboard: Data API off, visitor address forwarding on (Authentication, Rate Limits), email sender and domain, two-factor on, email templates from `supabase/templates` | First deployment |
| Verify per-visitor sign-in limits on the hosted project | First deployment |
| Procedure for people who lose their authenticator | Before the pilot |
| Limit on clinics per account | 1.8 |
| Lawyer (data protection rules effective 16 January 2027), PSE registration, Meta business verification | Owner, during Phase 1 |
| A real clinic to pilot with (PRD Q7) | Before Phase 2 |
| What "Reviews & Feedback" should contain | Before its phase |
| WhatsApp prices and policies rest on search summaries; check Meta's own pages | Before Phase 3 |
