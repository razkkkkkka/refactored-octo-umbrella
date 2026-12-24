# Database

Status: **accepted, 24 Dec 2026**. PostgreSQL on Supabase. Phase 1 is built: `supabase/migrations`, tested in `packages/db/test` on Supabase's PostgreSQL 17 through the transaction pooler. The booking design marked *tested* runs in `docs/spikes`. Later tables are design.

## Conventions

- `uuid` primary keys, `created_at` / `updated_at` as `timestamptz`, snake_case plural table names.
- Every tenant table: `organization_id uuid not null`, and `unique (organization_id, id)` so children can reference both columns.
- **Composite foreign keys everywhere between tenant tables.** A row in clinic A cannot point at a row in clinic B, even through a bug that bypasses RLS. *Tested.*
- Branch-owned tables also carry `branch_id not null`. Organization-wide tables with an optional branch say so explicitly.
- Status columns are `text` with a `check`, not Postgres enums, which are awkward to change.
- Money: `amount_minor bigint` and `currency char(3)`. Never floating point.
- `jsonb` only for data whose shape belongs to someone else (provider payloads, workflow definitions), validated in code.
- Things with history are archived (`archived_at`), not deleted. Privacy erasure is a separate, deliberate operation (see SECURITY).
- Index every foreign key and every column a policy uses. Composite indexes start with `organization_id` or `branch_id`.

## Schemas and roles

| Schema | Contents |
|---|---|
| `public` | Tenant tables. Data API disabled |
| `app` | Permission helpers and the booking function |
| `platform` | Super Admin tables and the totals view |
| `auth`, `storage`, `realtime` | Managed by Supabase |

| Role | Used by | Reach |
|---|---|---|
| `clinic_app` | Login for clinic mode | Nothing by itself; switches to `authenticated` inside a transaction. *Tested* |
| `authenticated` | A signed-in person | What RLS allows that person |
| `app_worker` | Jobs, webhooks, AI | One organization per transaction, set by `app.organization_id`. Proven in the spike; added with the first job in Phase 2 |
| `platform_app` | Login for platform mode | `platform.organization_overview` and `platform.staff`, for staff with two-factor; no grant on tenant tables. *Tested* |
| Supabase secret key | One Auth administration file | Bypasses RLS. Not for data |

## Core RLS pattern

`app.my_grants()` is the single definition of what a person may do: active member, active organization, branch not archived for roles limited to one, two-factor if the clinic requires it or the person has set it up. Helpers built on it answer "where does this person hold this permission?" as a set, so Postgres evaluates them once per query instead of once per row:

```sql
app.orgs_with('customers.read')       -- organizations, organization-wide grants only
app.orgs_with_any_scope('members.read')  -- organizations, any scope: for the staff directory
app.orgs_with_access()                -- organizations where the person may do anything at all
app.branches_with('appointments.read')-- branches; organization-wide grants expand to all of them

create policy appointments_read on appointments for select to authenticated
  using (branch_id in (select app.branches_with('appointments.read')));
create policy appointments_worker on appointments for all to app_worker
  using      (organization_id = (select app.worker_org()))
  with check (organization_id = (select app.worker_org()));
```

Update policies always have both `using` and `with check`; otherwise a user could move a row into a branch they cannot access. *Tested.*

Measured with 2.1M rows, 1,000 organizations and 3,000 branches: explicit branch filter 2.1 ms (index), RLS alone 158 ms (full scan). **Always filter explicitly.**

Checked locally on Supabase's own images: custom login roles work through the transaction pooler, and identity does not leak between people sharing a connection. To confirm once on the hosted project.

## Phase 1 tables

| Table | Columns beyond the conventions | Constraints and notes |
|---|---|---|
| `profiles` | `id` = `auth.users.id`, `full_name`, `avatar_path`, `locale` | One per person; visible to people who share an organization |
| `organizations` | `name`, `slug`, `status`, `default_currency`, `default_locale`, `require_mfa` | `slug` unique, reserved words refused |
| `branches` | `name`, `code`, `timezone`, `phone`, `address`, `archived_at` | `code` unique per organization; IANA zone validated |
| `organization_members` | `user_id`, `status` active/suspended | Unique (organization, user) |
| `permissions` | `key`, `description` | Global catalogue, changed by migration only |
| `roles` | `template_key`, `name` | Each organization gets its own copy of seven templates, named in its language, and can add roles (`template_key` null). Owner cannot be changed, and the seven cannot be deleted. Deleting needs a role that nobody has and no open invitation uses |
| `role_permissions` | `role_id`, `permission_key` | |
| `member_role_assignments` | `member_id`, `role_id`, `branch_id` null = whole organization | Unique, nulls not distinct |
| `invitations` | `email`, `token_hash`, `role_id`, `branch_id`, `expires_at`, `accepted_at`, `revoked_at` | One open invitation per email; only the hash is stored. `role_id` becomes null when the role of an ended invitation is deleted; a check keeps it for every invitation that can still be accepted |
| `audit_logs` | `branch_id`, `actor_type` user/ai/system/platform, `actor_id`, `action`, `entity_type`, `entity_id`, `changes`, `request_id` | Written by triggers in the same transaction; updates and deletes are refused even for the database owner. Personal fields are logged by name only |
| `platform.staff` | `user_id`, `status` | Who may enter platform mode |

Rules enforced by the database, with error codes the domain layer translates: one active owner (`BC001`) and one active branch (`BC002`) always remain, even under simultaneous requests; time zones must exist (`BC003`); invitations fail with one indistinguishable error (`BC004`); nobody can be invited to an archived branch (`BC005`); a role that a member has, suspended ones included, or that an open invitation uses cannot be deleted (`BC006`). Deleting a role ends its expired invitations, so they cannot be sent again; the activity log keeps which role they had. Suspending a person revokes the open invitations they sent. Archiving a branch revokes the open invitations to it and rests the roles limited to it; restoring brings back the roles, not the invitations. A new invitation replaces an expired one to the same address. Rules that lock the organization use `for no key update`: rows that refer to it hold a key share, and a plain `for update` makes simultaneous changes deadlock. Update grants name columns, so `organization_id`, `status` and similar fields cannot be changed by an ordinary edit. `app.create_organization` creates organization, first branch, roles and owner in one transaction.

`users` in the brief is Supabase's `auth.users` plus `profiles`.

## Later tables

Column lists are finalized at the start of each phase. Listed here to check that they fit together.

**Phase 2: clinic core**

| Table | Purpose and key rules |
|---|---|
| `customers` | Organization-wide, `home_branch_id`, lifecycle status, lead source. Phone in E.164; duplicate phone or email warns rather than blocks, since families share numbers |
| `customer_tags`, `customer_tag_links` | |
| `customer_notes` | `sensitivity` normal/restricted; restricted needs its own permission |
| `consent_records` | Append-only: purpose, channel, granted or withdrawn, source, wording version |
| `treatment_categories`, `treatments` | Duration, buffers before and after, description approved for AI use and by whom |
| `treatment_branch_settings` | Price and availability per branch |
| `treatment_requirements` | Which practitioners, room types and equipment a treatment needs |
| `practitioners`, `rooms`, `equipment` | Each has a row in `bookable_resources` |
| `practitioner_treatments` | Who is qualified for what |
| `working_hours`, `schedule_exceptions` | Local time by weekday; holidays, leave and extra hours |
| `bookable_resources`, `resource_allocations` | See Booking. `appointment_resources` in the brief is `resource_allocations` |
| `appointments` | Branch, customer, status, source (staff, AI, walk-in, online), cancellation reason |
| `appointment_services` | Several treatments per visit; price and duration copied at booking time |
| `appointment_events` | Status history |
| `booking_holds` | Who holds what, for which conversation, until when |
| `waitlist_entries` | |
| `payments` | Amounts recorded at the clinic; provider reference later |
| `outbox_events` | Event type, payload of identifiers, dispatch state |

**Phase 3:** `channels`, `channel_credentials` (encrypted, server-only), `customer_channel_identities`, `conversations`, `messages`, `message_deliveries`, `webhook_events`, `message_templates`, `ai_runs`, `ai_action_proposals`, `usage_events`, `knowledge_articles`

**Phase 4:** `leads`, `lead_stages`, `lead_activities`, `packages`, `customer_packages`, `memberships`, `segments`, `campaigns`, `campaign_recipients`, `suppressions`

**Phase 5:** `staff_profiles`, `shifts`, `leave_requests`, `inventory_items`, `inventory_stock`, `inventory_movements` (append-only; stock is their sum), `suppliers`, `purchase_orders`, `purchase_order_lines`, `tasks`, `checklists`, `expenses`, `expense_categories`, `refunds`, `documents`, `approvals`, `incidents`, `notifications`

**Phase 6:** `workflows`, `workflow_versions` (immutable once published), `workflow_executions`, `workflow_step_executions`, `insights`

**Phase 7, `platform` schema:** `plans`, `plan_entitlements`, `subscriptions`, `entitlement_overrides`, `usage_daily`, `support_access_grants`, `platform_audit_logs`

## Booking

```sql
constraint no_double_booking exclude using gist
  (resource_id with =, during with &&) where (released_at is null)
```

- Ranges are half-open `[start, end)`, so back-to-back bookings are fine. Buffers are part of the range.
- `app.allocate` authorizes the caller, locks the resources in a fixed order, releases lapsed holds, then inserts. If the constraint refuses, the service returns `SLOT_TAKEN` with alternatives.
- A practitioner can work at several branches and is still one resource, so they cannot be booked in two places at once.
- Rescheduling releases and allocates in one transaction. If the new slot is taken, the old one is kept.
- Equipment with several units has one resource per unit.
- Working hours, qualifications and booking limits are checked in the booking service. Staff with `appointments.override` can go outside hours; nobody can override an overlap.
- No-show and completed bookings keep their allocation; cancellation releases it.

*Tested:* overlap refused; cross-branch practitioner conflict; hold blocks and expires; direct writes refused; 40 simultaneous requests for one slot gave 1 success, 39 clean refusals and no deadlocks.

*Not proven:* removing the ordered locking did not make the race test fail, so the test does not show that the ordering is what prevents deadlocks. The Phase 2 suite needs a stronger concurrency test.

## Migrations and tests

Forward-only SQL files in `supabase/migrations`. Breaking changes go in two releases: add, then remove. A test reads the catalogue and fails if any `public` table lacks RLS, policies, `organization_id` (outside a short allowlist) or an index on a foreign key.
