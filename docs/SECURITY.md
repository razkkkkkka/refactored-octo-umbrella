# Security and privacy

Status: **accepted, 24 Dec 2026**.

## Tenant isolation: three independent layers

| Layer | Stops | If it fails |
|---|---|---|
| 1. Domain service checks the permission | Actions a person may not take | RLS returns nothing or refuses the write |
| 2. RLS on every tenant table | Queries with a wrong or missing filter | Composite keys still prevent cross-clinic links |
| 3. Composite foreign keys and constraints | Rows that connect two clinics | |

A failure in one layer must not be enough to leak data. Hiding something in the interface is never counted as a layer.

**The database connection is encrypted** and checked against Supabase's root certificate, unless the database is on the same machine. Nothing in the address can switch that off.

**Identity is verified, then set per transaction.** The application verifies the session token, opens a transaction, switches to the `authenticated` role and sets the user ID for that transaction only. Pooled connections carry nothing over. Forgetting this step gives a permission error, not open access.

## Roles and permissions

A person is a member of an organization. A member has role assignments. An assignment covers the whole organization or one branch. A role is a set of permission keys. Code checks keys, never role names.

Phase 1 permission keys: `organization.manage`, `branches.manage`, `members.read`, `members.manage`, `roles.manage`, `audit.read`. Later modules add their own through migrations.

Default roles (copied to each clinic, editable except Owner):

| | Owner | Admin | Manager | Receptionist | Therapist | Finance | Marketing |
|---|---|---|---|---|---|---|---|
| Typical scope | Organization | Organization | Branch | Branch | Branch | Organization | Organization |
| Organization settings, roles | yes | yes | | | | | |
| Transfer or close organization | yes | | | | | | |
| Branches | yes | yes | | | | | |
| See members | yes | yes | yes | yes | yes | yes | yes |
| Invite and manage members | yes | yes | own branch | | | | |
| Audit log | yes | yes | | | | | |
| Customers | yes | yes | yes | yes | own appointments | name on transactions | contact and segments |
| Restricted notes | yes | | | | own customers | | |
| Appointments | yes | yes | yes | yes | view own | | |
| Transactions, expenses, reports | yes | yes | own branch | record payments | | yes | |

Rules against privilege escalation:
- Nobody can grant a permission they do not hold, or a scope wider than their own.
- Only an owner can make or remove an owner. The last active owner cannot be removed or suspended.
- People cannot change their own role assignments, or a role they have themselves. Owners are the exception for the second: they can change every role except Owner, because no other role can change what an owner may do.
- Changing a role works like handing one out: nobody gives or takes a permission they do not hold for the whole clinic. *Built in 1.7.*
- A changed role counts from the next request of everyone who has it. Open invitations stay valid and give what the role allows when they are accepted.
- Managing the team or roles includes seeing the team; a role cannot have one without the other. Everyone with any access sees the clinic's branches and the names of its roles.
- Invitations are bound to an email address, single-use, expire after 7 days, and only a hash is stored. *Built in 1.6.* The clinic's name is shown only to the signed-in person the invitation was sent to; a link alone reveals nothing. While someone signs in or creates an account, the token waits in a cookie that scripts cannot read.
- A role limited to an archived branch gives nothing until the branch is restored.
- Members' email addresses are shown only to people who manage members.

## Accounts

Supabase Auth with verified email. *Built in 1.3; each point has a test unless noted.*

- **Session:** kept in cookies that browser scripts cannot read. Every request verifies the token's signature, then checks in the database that the session has not been signed out, so signing out elsewhere works at once instead of when the token expires.
- **Two-factor:** available to everyone, can be required by a clinic, always required for platform staff. Once a person has set it up, the database gives no clinic access to a session that has not passed it.
- **Password reset:** needs an emailed link opened in the last 15 minutes, plus two-factor if set up. It signs out every device.
- **Emailed links** act on a button press, so mail scanners that open links do not use them up. Each works once.
- **Account discovery:** sign-up, resend and reset answer the same for known and unknown addresses, including when Auth itself would not. Response times are not equalized; a careful observer might still measure a difference.
- **Rate limits:** Supabase Auth limits attempts per visitor address. All requests come from our server, so it passes on the visitor's address, using the secret key in one server-only file. *Not yet tested: this must be switched on in the hosted project (Authentication, Rate Limits) and verified there.*
- **Sign-up by invitation only:** the setting `SIGN_UP=invitation` lets only people with an open invitation create an account, with the address it was sent to. Off for now. It does not limit who creates clinics, and it is checked by our server: Auth itself would still accept a sign-up from someone holding the project's publishable key, which we never send to browsers.
- **Lost authenticator:** there is no self-service recovery yet. Decide the procedure before the pilot.

## Super Admin

A mode of the same application (ADR-4) with its own database role, which has no grant on clinic tables. It sees organizations and totals. Entering the mode needs a record in `platform.staff` and a two-factor session; the database checks both on every query, so a mistake in the interface does not open it.

The same account may also belong to clinics. The two never mix: platform rights give nothing in clinic mode, and owning a clinic gives nothing in platform mode. Staff records are added directly in the database for now, never through the application.

Looking inside a clinic's workspace for support is not possible yet. When it is built (Phase 7) it needs that clinic's approval, names a reason, expires automatically and appears in both activity logs.

## AI

Customer messages are untrusted input and may try to manipulate the model. The protection is in what the model *can* do, not in what the prompt asks:

- The AI runs as `ai` with its own small permission set, limited to one organization and to the customer in that conversation. It has no tool that searches or lists customers.
- The server supplies organization and customer identity. The model never chooses them.
- Identity is matched by channel account. Someone who writes "I am Sarah" does not get Sarah's appointments.
- Medical content is escalated by a separate check. If that check fails or times out, the message goes to a person.
- The clinic can switch the AI to suggestions only, or off, immediately. A person joining a conversation pauses it.
- Consequential actions need confirmation by someone who has the permission themselves.
- Restricted notes, payment details and internal notes are never sent to the model.
- Customers are told they are talking to an assistant and can ask for a person at any time.

## Secrets and integrations

- Secrets live in the hosting platform's environment, never in the repository or in `NEXT_PUBLIC_` variables. Server modules import `server-only`. CI scans for leaked secrets.
- Each clinic's channel tokens are encrypted with a key held outside the database and can be read only by the worker.
- Webhooks: signature verified on the raw body, replay blocked by unique provider ID, tenant resolved from the receiving account and never from the payload text.
- Payments: hosted provider pages only. Card numbers never reach our servers.
- File uploads: private storage, type and size limits, short-lived signed URLs, path starts with the organization ID.

## Web application

Strict Content Security Policy, secure and `HttpOnly` cookies, `SameSite=Lax`, no framing. Every Server Action and Route Handler validates input and authorizes by itself. Responses contain only the fields a screen needs. Logs and error reports carry identifiers, not names, phone numbers or message text.

## Privacy

**Legal review is needed before a clinic uses real customer data**; this document is not legal advice.

- Collect the minimum. Each sensitive field needs a stated purpose.
- Consent is stored per purpose and channel, with the wording shown. Withdrawal is checked at send time, not when the campaign is created.
- Export and erasure per customer. Erasure removes personal data and keeps anonymous financial and audit records. Audit entries for personal fields therefore store the *name* of the changed field, not its value.
- Retention periods are set per clinic for conversations and inactive customers.
- Processors to disclose: Supabase, Vercel, OpenAI, Meta, Trigger.dev, and the email and monitoring providers.

### Indonesia

| Point | What we know | Action |
|---|---|---|
| Personal Data Protection Law (UU 27/2022) | Implementing regulation GR 33/2026 was issued on 16 July 2026 and takes effect on **16 January 2027**, before the pilot. Fines can reach 2% of annual revenue | Lawyer to confirm our obligations before Phase 2 ends |
| Health data | In the law's "specific" category, which has stricter rules. Some treatment records may qualify | Keep clinical detail out of the MVP (PRD Q5); restrict notes |
| Roles | The clinic decides why data is used; we process it for them | Data processing agreement for each pilot clinic |
| Data leaving Indonesia | Hosting in Japan and AI processing abroad are cross-border transfers. The regulation sets a tiered test: adequate country, binding safeguards, then consent | Ask the lawyer which tier applies. No Supabase region in Indonesia was found |
| Data protection officer, impact assessment | Required for some organizations; thresholds not confirmed | Ask the lawyer |
| Registration as an electronic system provider (PSE) | Private providers, domestic and foreign, must register before operating; blocking is the final sanction | Owner to register through OSS before the pilot |

Sources: [Norton Rose Fulbright](https://www.nortonrosefulbright.com/en/insights/publications/2026/09/indonesias-new-personal-data-protection-rules), [Rödl](https://www.roedl.com/en/insights/major-data-privacy-development-indonesia-enacts-implementing-regulation-for-the-pdp-law-gr33-2026/), [Katadata](https://katadata.co.id/finansial/makro/6a9979b7c5745/pp-pelindungan-data-pribadi-berlaku-januari-2027-ini-aturan-baru-data-anak), [Komdigi Regulation 5/2020](https://jdih.komdigi.go.id/produk_hukum/view/id/759/t/peraturan%2Bmenteri%2Bkomunikasi%2Bdan%2Binformatika%2Bnomor%2B5%2Btahun%2B2020). Read as search summaries, not in full.

## Checked on every change

Isolation tests per table; permission tests for allowed and refused roles; the catalogue test in DATABASE.md; dependency audit; a security review at the end of each phase and an external penetration test in Phase 8.
