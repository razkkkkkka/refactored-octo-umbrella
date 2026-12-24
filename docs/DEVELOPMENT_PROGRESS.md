# Development progress

**Current state:** Phase 1 in progress. Increments 1.0 to 1.7 are complete: people can create an account, secure it, create a clinic, manage its branches, invite and manage its team, and decide what each role allows.
**Next task:** increment 1.8, audit log, security headers, rate limits, monitoring, review.

## Decisions by the owner, 24 Dec 2026

1. Indonesia first as a pilot, global afterwards.
2. All database access goes through our server (ADR-2).
3. Super Admin is an account mode of the same application for the MVP (ADR-4, revised).
4. The visual direction is approved.
5. The database stays in Tokyo.
6. The product specification is complete as received.
7. The GitHub repository may be public.
8. Archiving a branch cancels its open invitations. Roles limited to it are kept and work again when it is restored.
9. The switch for sign-up by invitation only is built, and stays off for now.
10. Nobody can edit a role they have themselves. An owner can edit every role except Owner.
11. When a role changes, open invitations with it stay valid and give what the role allows when they are accepted.
12. A role can be deleted only when no member has it and no open invitation uses it. Old invitations do not block deleting.

## Needed from the owner

| | What | When |
|---|---|---|
| 2 | Before the first deployment, in the Supabase dashboard: switch off the Data API, switch on visitor address forwarding for rate limits, set the email sender. In the hosting environment: `SMTP_URL` and `EMAIL_FROM` for our own emails | Before the first deployment |
| 3 | An Indonesian lawyer for the questions in SECURITY, Indonesia; PSE registration | Start during Phase 1 |
| 4 | Meta business verification and app review | Start during Phase 1 |

## Roadmap

| Phase | Outcome that ends it |
|---|---|
| 1 Foundation | A clinic can sign up, set up branches and staff, and nobody can see another clinic |
| 2 Core operations | A clinic can run its daily calendar and customer records here. **Pilot starts** |
| 3 AI communication | Real WhatsApp conversations end in real bookings, with safe handover |
| 4 Growth | Leads are tracked to revenue; campaigns respect consent |
| 5 Operations | Shifts, stock and daily administration are managed here |
| 6 Automation | Owners build workflows and ask questions about their business |
| 7 Platform | Plans, limits, billing and Super Admin |
| 8 Readiness | External security test, load test, recovery rehearsal, launch |

Security, tests, error monitoring and documentation belong to every phase. Phase 8 verifies them; it does not introduce them.

## Phase 1 increments

Each is small enough to review alone and leaves the project working.

| | Increment | Proof |
|---|---|---|
| 1.0 done | Workspace, strict TypeScript, lint with module boundaries, CI, local Supabase | CI green; a deliberate boundary violation fails |
| 1.1 done | Tenancy migrations, RLS, database roles, isolation and catalogue tests | Spike checks pass against real migrations and a Supabase connection pooler |
| 1.2 done | Tokens, fonts, Phase 1 components, component gallery (development only) | Contrast and accessibility checks pass |
| 1.3 done | Sign-up, sign-in, reset, two-factor | End-to-end tests with the local mail catcher |
| 1.4 done | Create organization, application shell, organization switching | Two organizations in two tabs stay separate |
| 1.5 done | Branch management | All five view states tested |
| 1.6 done | Members, invitations, suspension | Escalation attempts refused |
| 1.7 done | Roles and permission editor | Allowed and refused cases for every permission |
| 1.8 | Audit log, security headers, rate limits, monitoring, review | Phase 1 criteria below all pass |
| 1.9 | Platform mode: switch for staff accounts, list of clinics with totals | Refused without a staff record or two-factor |

## Phase 1 acceptance criteria

**Isolation**
1. For every tenant table, automated tests show that a member of clinic A cannot read, create, change or delete clinic B's rows, including by calling Server Actions directly with B's identifiers.
2. A branch-scoped member cannot reach another branch's data where the table is branch-owned.
3. Adding a table without RLS, policies or `organization_id` makes CI fail.
4. Browsers cannot query tables with the publishable key. No secret appears in the client bundle.

**Accounts and access**

5. A person can sign up, verify email, sign in, reset a password and use two-factor authentication.
6. A new user creates a clinic with a first branch and becomes its owner in one step; a failure leaves nothing half-created.
7. An invitation works once, only for the invited email, and not after expiry or revocation.
8. Suspending a member blocks their next request without waiting for their session to expire.
9. Nobody can grant more access than they have, change their own roles, or remove the last owner. Tested through the server, not only the interface.
10. A person in two clinics can switch between them, with different permissions in each.

**Records**

11. Every change to organizations, branches, members, roles and invitations appears in the audit log with actor, time and changed fields, and the application cannot edit or delete entries.

**Platform mode**

12. Only accounts with a staff record and a two-factor session can enter. It shows totals, and no clinic's people or customers.

**Quality**

13. Every screen has working loading, empty, error and no-permission states, at 360 px and 1440 px width.
14. No serious automated accessibility findings; all Phase 1 journeys can be completed by keyboard.
15. Every visible control works. Navigation shows no unbuilt module.
16. Type check, lint, database, domain and end-to-end tests pass in CI from a clean checkout.
17. Documentation matches what was built.

## External dependencies

| Dependency | Phase | Start | Notes |
|---|---|---|---|
| GitHub, Supabase, Vercel | 1 | Now | |
| Transactional email with a verified domain | 1 | Now | Supabase's built-in sender is not meant for production |
| **Meta business verification, app review, advanced access** | 3 | **During Phase 1** | WhatsApp and Instagram; needs a registered business, a website with a privacy policy and screen recordings |
| Legal review of privacy, health data and WhatsApp use | 2 and 3 | Now | |
| Error monitoring | 1 | Increment 1.8 | |
| Trigger.dev | 2 | Phase 2 | |
| OpenAI account; request zero data retention | 3 | Phase 2 | Approval is at OpenAI's discretion |
| Payment provider (Midtrans or Xendit) | 7, or 2 if deposits are needed | After Q6 | |

## Log

### 24 Dec 2026: preparing the first deployment
**Done**
- Connections to any database that is not on the same machine are encrypted and check the server's certificate. Before, a hosted address without extra settings would have been used without encryption.
- `docs/DEPLOYMENT.md`, `supabase/first-deployment.sql` (random passwords for the two logins, shown once) and the server region, Tokyo.

**Tested:** 142 unit and database tests and 90 browser tests. The preview setup was rehearsed locally at tablet size: sign-up closed, no mail server, an account made the dashboard's way, then sign-in, clinic, team and branches. The password script was run and the old password stopped working.

**Database:** with the owner's approval all eight migrations were applied to the hosted project. Its columns, constraints, indexes, functions, policies, triggers and grants are identical to the tested local database, and Supabase's security check reports nothing. **These migrations are now final.**

**Not done:** the application itself is not deployed. The certificate check against Supabase's real server can only be confirmed there (`/api/health`).

### 24 Dec 2026: increment 1.7
**Done**
- Roles page, a tab of Team, for people with `roles.manage` for the whole clinic: what each role allows, how many members have it, how many invitations are open.
- Creating roles, renaming them, choosing their permissions, and deleting roles the clinic added. A role in use says by how many, instead of offering a deletion that would be refused.
- Nobody changes a role they have, or gives or takes a permission they lack. The database enforces both.
- Old invitations no longer block deleting a role. They stay as history without it; expired ones end, so they cannot be sent again.

**Decided on the way**
- An owner who also has another role may still edit that role. Otherwise an only owner could end up with a role that nobody can edit.
- Taking a permission out of a role also needs holding it, as with the roles of a member.
- Managing the team or roles always includes seeing the team, because both work on that list. A role needs at least one permission.
- The seven starting roles can still not be deleted, as before.

**Tested:** 133 unit and database tests and 90 browser tests. For each of the six permissions, a role with only that permission opens its own part and nothing else, for the whole clinic and for one branch. The actions were called from the owner's page with an admin's, a manager's and a stranger's session, and refused. Of 23 protections removed once each, 21 made a test fail. The other two are the application's checks on the list of roles; the database function behind it applies the same ones.

**Fixed on the way**
- A role without `members.read` would have hidden the clinic's branches, which also broke `branches.manage` on its own.
- After a refused save the checkboxes fell back to their first state, although the form still looked filled in.
- Sending an expired invitation again while its role is being deleted could deadlock.

**Known issues**
- `audit.read` can be put into a role and the database applies it, but its screen arrives in 1.8.

### 24 Dec 2026: increment 1.6
**Done**
- Team page for everyone with `members.read`: active and suspended members, search, pages of 25. People with `members.manage` also see email addresses and open invitations.
- Inviting by email, resending, cancelling, and accepting, also for people who first create an account, change account or pass two-factor.
- Changing roles, one or several per person, each for the whole clinic or one branch. Suspending and reactivating.
- Archiving a branch cancels its open invitations. Roles limited to it rest and return with it. Someone left without any access is told so.
- Sign-up by invitation only: built, off (`SIGN_UP`).
- The application sends its own emails over SMTP (`SMTP_URL`, `EMAIL_FROM`); locally into the test mailbox.

**Tested:** 106 unit and database tests and 80 browser tests. All five view states at 360 and 1440 px. The actions were called from the owner's page with a branch manager's and a stranger's session, and refused both. Each of 15 protections was removed once, and a test failed each time; the clinic filter on the member list first went unnoticed and now has its own test.

**Fixed on the way:** two people changing owners or suspending each other at the same moment could end in a database deadlock, shown as an unexpected error. The old test accepted that; it no longer does.

**Known issues**
- Nothing limits how many invitation emails a clinic can send yet (1.8, rate limits).
- Taking away someone's right to invite leaves the invitations they already sent open. Suspending them does cancel those. They are visible in the list and can be cancelled there.
- Invitation emails use the sender's language, because the receiver's is unknown.
- With sign-up by invitation only, the owner of a new clinic has no way in. Decide this before switching it on.

### 24 Dec 2026: increment 1.5
**Done**
- Branches page for people with `branches.manage`: list, search by name or code, add, edit, archive, and restore from a list of archived branches.
- Phone numbers can be typed the Indonesian way and are stored in international format.
- Decided: the branch switcher in the top bar waits for Phase 2. No screen depends on a chosen branch yet, so it would be a control without effect.
- Restoring was not in the original list. Without it a mistaken archive would be permanent, and the archived branch would keep its code out of reach.

**Tested:** 77 unit and database tests and 58 browser tests. All five view states at 360 and 1440 px; the error state by really cutting the database connection of a second server. The actions were called from the owner's page with a colleague's and a stranger's session, and refused both. Removing the permission check, the outdated-page check, the clinic filter or the archived filter made tests fail.

**Fixed on the way,** all found by the new outage test:
- "Try again" on the error page only redrew the error. It now asks the server again.
- The error page had no title.
- A database connection lost while in use raised an uncaught exception in the server.

**Known issues**
- Archiving a branch does not touch the roles and open invitations limited to it. *Solved in 1.6.*
- If the server cannot be reached while saving, branch forms keep what was typed. The older forms (account, clinic settings) still show the error page instead.

### 24 Dec 2026: increment 1.4
**Done**
- Clinic creation: clinic, first branch, seven roles and ownership in one step or not at all.
- Application shell: sidebar, icon bar and phone navigation; clinic switcher; account menu; clinic chooser for people with several clinics.
- Home page showing the clinic's branches and the person's access. Clinic settings with the clinic's name, refusing edits based on an outdated page.
- The database also refuses clinic creation and invitations to a session that still owes its second factor.
- The hosted Supabase project was inspected, not changed: Tokyo, Postgres 17 as locally, empty, with the privileges our migrations need.

**Tested:** 66 unit and database tests and 47 browser tests. Two clinics in two tabs stay separate. Someone else's clinic answers exactly like one that does not exist. Removing the outdated-page check or the address message made tests fail; removing the application's suspended-member filter did not, because row level security refuses independently.

**Fixed on the way:** the sidebar covered the page above 1100 px. Found by looking at screenshots; a test now measures it.

**Not done:** migrations are not applied to the hosted project; that belongs to the first deployment. CI ran on GitHub for the first time after this increment, and every step passed.

**Known issues**
- There is no limit yet on how many clinics one account can create (1.8).
- A clinic's web address cannot be changed after creation.

### 24 Dec 2026: increments 1.2 and 1.3, product specification
**Done**
- Specification v1.0 condensed into `docs/FEATURES.md` and mapped to phases. Default roles are now seven, named in the clinic's language.
- 1.2: design tokens, self-hosted fonts, components, and a component gallery that exists only when switched on.
- 1.3: sign-up with email confirmation, sign-in, password reset, two-factor, account page, Indonesian and English for screens and emails, error pages.
- The database now refuses clinic access to a session that skipped two-factor, and recognizes signed-out sessions at once.

**Tested:** 58 unit and database tests and 33 browser tests against a production build, with real emails from the local mailbox and real authenticator codes. Every screen passes automated accessibility checks and fits at 360 and 1440 px. Removing the session check, the two-factor redirect, the script-proof cookie or the account-discovery protection made tests fail. No secrets in the client bundle.

**Fixed on the way:** Auth revealed registered addresses in two situations; a signed-out device would have kept access until its token expired.

**Not done:** nothing has run on a hosted Supabase project or in CI. Per-visitor sign-in limits need checking on the hosted project. Production email needs a sender and a domain.

**Known issues**
- Someone who loses their authenticator cannot recover access alone.
- Dark colours exist in the components, but there is no setting for them yet.

### 24 Dec 2026: increments 1.0 and 1.1
**Done**
- 1.0: pnpm workspace, strict TypeScript, ESLint 10 with enforced layer boundaries, Next.js application shell with a health check, CI workflow, local Supabase.
- 1.1: six migrations covering ten tenant and account tables, platform staff, row level security, database roles, clinic creation, invitations, owner and branch rules, activity log. Database client and typed error results.

**Tested:** 54 automated tests: 45 against Supabase's own Postgres through the transaction pooler, 9 on layer boundaries and error handling. The database tests cover isolation for every tenant table found in the catalogue, privilege escalation, suspension, two-factor, invitations, platform mode, the activity log and pooled connections. Eleven protections were removed one at a time, and a test failed each time, including both race conditions. The health check was tried with the database up and down. No secrets in the client bundle.

**Not done:** CI has not run on GitHub; nothing has run on a hosted Supabase project; `app_worker` waits for the first background job.

**Known issues**
- The home page is a placeholder saying the application is under development, until 1.3.
- Server Actions do not exist yet, so criterion 1 is met only at the database level.
- Supabase's default image host is blocked in the cloud build environment. `pnpm db:start` uses Docker Hub, Supabase's other official registry.

### 24 Dec 2026: architecture and planning
**Done:** eight documents plus `CLAUDE.md`; design preview; database spike for tenancy and booking.

**Tested:** `docs/spikes/run.sh`, 27 checks on PostgreSQL 16, passing on repeated runs. Removing the exclusion constraint, the suspended-member check or a composite key made the matching check fail. RLS timing measured on 2.1M rows. Text contrast and both chart palettes computed.

**Not done:** application code; anything on a real Supabase project (pooler, custom roles, function ownership).

**Known issues:** the race test does not isolate the effect of ordered locking. WhatsApp pricing and policy statements rest on search summaries and need checking on Meta's own pages.
