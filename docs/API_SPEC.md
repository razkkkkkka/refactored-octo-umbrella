# API specification

Status: **accepted, 24 Dec 2026**. Phase 1 is specified in full; later interfaces are outlined.

## Three kinds of interface

| Kind | Used for | Authentication |
|---|---|---|
| Server Components calling domain services | Reading data for a page | Session |
| Server Actions | Changes made in the interface | Session, checked inside every action |
| Route Handlers under `/api` | Webhooks, exports, health | Signature or session |

There is no public API for third parties yet. The Supabase Data API is disabled.

## Results

```ts
type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string; fields?: Record<string, string> } };
```

| Code | Meaning |
|---|---|
| `VALIDATION` | Input invalid; `fields` says where |
| `UNAUTHENTICATED` | No valid session |
| `FORBIDDEN` | Member without the permission |
| `NOT_FOUND` | Missing, or belongs to another organization. The two are never distinguished |
| `CONFLICT` | State changed or value already used |
| `SLOT_TAKEN` | Booking overlap; includes alternatives (Phase 2) |
| `RATE_LIMITED` | Try later |
| `INTERNAL` | Unexpected; carries a reference ID and no detail |

Lists use cursor pagination, default 25, maximum 100. The lists of branches and roles are the exception: they are short and loaded whole. The cursor is the last row's identifier. Edits send the version they were based on (`updated_at`, or for a role and for a member's roles a hash of them) and get `CONFLICT` if someone else changed the record. Creating actions that could be double-submitted accept an idempotency key. Dates are ISO 8601 with offset; money is `{ amountMinor, currency }`.

## Phase 1 actions

| Action | Permission | Input | Specific failures |
|---|---|---|---|
| `signUp`, `signIn`, `signOut`, `resendConfirmation`, `requestPasswordReset` *Built* | none | name, email, password | Same response whether or not the account exists. With `SIGN_UP=invitation`, `signUp` needs an opened invitation to the same address |
| `openEmailLink` *Built* | none | link token | Used or expired link |
| `setNewPassword` *Built* | emailed link opened under 15 minutes ago, plus two-factor if set up | password | Weak or unchanged password |
| `enrolSecondFactor`, `verifySecondFactor`, `removeSecondFactor` *Built* | own account | code | Wrong code |
| `saveProfile` *Built* | own account | name, locale | |
| `createClinic` *Built* | signed in, confirmed email, two-factor if set up | name, address, first branch name and time zone. Currency is IDR during the pilot | `CONFLICT` address in use or reserved |
| `saveClinic` *Built: name* | `organization.manage` | name, version; later defaults and security settings | `CONFLICT` if someone else changed it first (`changed_meanwhile`) |
| `createBranch`, `updateBranch`, `archiveBranch`, `restoreBranch` *Built* | `branches.manage` for the whole clinic | name, code, time zone, optional phone and address; version for all but `createBranch` | `CONFLICT` code in use, also by an archived branch (`code_taken`); last active branch (`last_branch`); someone else changed it first (`changed_meanwhile`) |
| `inviteMember` *Built* | `members.manage` | email, role, branch or whole organization | `FORBIDDEN` if granting more than own access (`beyond_own_access`); `CONFLICT` already a member, already invited, or branch archived. If only the email fails, the invitation is saved and the answer carries a warning |
| `resendInvitation`, `revokeInvitation` *Built* | `members.manage` | invitation | `FORBIDDEN` if it gives more than own access; `CONFLICT` accepted or cancelled meanwhile. Resending makes a new link; the earlier one stops working |
| `acceptInvitation` *Built* | signed in, matching email | token | `NOT_FOUND` for expired, used, revoked or someone else's |
| `setMemberRoles` *Built* | `members.manage` | member, all assignments, version | `FORBIDDEN` own roles or more than own access; `CONFLICT` last owner, branch archived, or someone else changed them first; at least one role |
| `suspendMember`, `reactivateMember` *Built* | `members.manage` for the whole clinic | member | `FORBIDDEN` oneself, or an owner unless the caller is one; `CONFLICT` last owner |
| `createRole`, `updateRole`, `deleteRole` *Built* | `roles.manage` for the whole clinic | name and permissions, at least one; version for all but `createRole` | `FORBIDDEN` giving or taking a permission the caller lacks (`beyond_own_access`), the Owner role (`owner_role`), a role the caller has (`own_role`), deleting a starting role (`starting_role`); `CONFLICT` name in use (`role_name_taken`), role in use (`role_in_use`), someone else changed it first; `VALIDATION` managing the team or roles without seeing the team (`needs_members_read`) |
| `listAuditLog` | `audit.read` | filters, cursor | |

Platform mode (increment 1.9): `listOrganizations` returns the totals view. It needs a staff record and a two-factor session.

`GET /api/health` returns `{"status":"ok"}`, or 503 with `{"status":"unavailable"}` when the database cannot be reached. *Built.*

## Later interfaces

**Booking service (Phase 2):** `findAvailability`, `holdSlot`, `bookAppointment`, `rescheduleAppointment`, `cancelAppointment`, `recordArrival`, `completeAppointment`, `markNoShow`, `joinWaitlist`. Used identically by the interface, the AI and workflows.

**Webhooks (Phase 3):** `GET` and `POST /api/webhooks/meta`. Verify signature on the raw body, store by provider ID, return 200, process in a job.

**Events:** `{ id, type, version, organizationId, branchId?, occurredAt, actor, data }`, with identifiers only in `data`. Consumers ignore an `id` they have already handled.
