# Architecture

Status: **accepted, 24 Dec 2026**. Changing a decision below needs the owner's agreement.

## Shape of the system

A modular monolith: one codebase, one database, one web application with two modes (clinic and Super Admin), and background workers. Modules have hard boundaries in code so that one could be split out later, but nothing is split until load or team size demands it.

```
 Clinic staff            Platform owner           Customers (WhatsApp, Instagram)
      |                        |                              |
 clinic mode              platform mode                 webhooks
 apps/web /[clinic]       apps/web /platform            verify, store, acknowledge
      |                        |                              |
      +-------- packages/domain (business rules, no UI) ------+
                               |
                        packages/db
            withUser        withPlatform         withWorker
          (staff identity) (platform tables)  (one organization)
                               |
              Supabase PostgreSQL: RLS, constraints, outbox
                               |
                      outbox -> Trigger.dev jobs
                               |
             WhatsApp, Instagram, OpenAI, payments, email
```

### Repository

```
apps/web           the application: clinic mode, platform mode, webhooks
apps/jobs          Trigger.dev tasks (from Phase 2)
packages/domain    modules/<name>/{service,schema,events,errors}.ts
packages/db        connections, generated types, query helpers
packages/ui        design tokens and components
supabase/          SQL migrations, seed for local development
docs/
```

Dependencies point one way: `apps -> domain -> db`, and `apps -> ui`. A module imports another module only through its public `index.ts`; a lint rule enforces it. pnpm workspaces only; a build orchestrator is added when builds are slow enough to need one.

### Request path for a change

1. A Server Action parses input with Zod.
2. It resolves the actor from the verified session and the organization from the URL.
3. It calls a domain service, which checks the permission and applies the business rule.
4. The service works in one database transaction, under RLS as that user. The change, its audit entry and its outbox event commit together or not at all.
5. The action returns a typed result. Expected failures (slot taken, not allowed) are values, not exceptions.

## Decisions

### ADR-1 Shared database, shared schema, RLS on every tenant table
A database or schema per clinic isolates more strongly but makes migrations, pooling and platform reporting very hard at hundreds of tenants. Shared tables with `organization_id`, RLS and composite foreign keys scale further. A large customer with contractual isolation needs can get a separate deployment later.

### ADR-2 Server-side Postgres connection under RLS; Supabase Data API off
**The main departure from typical Supabase usage.** The usual pattern queries tables with `supabase-js` through the auto-generated API.

| | `supabase-js` and Data API | Server connection (recommended) |
|---|---|---|
| Transactions spanning several writes | Only inside SQL functions | In TypeScript services |
| Where business logic ends up | Drifts into PL/pgSQL | Domain layer, as the brief asks |
| Attack surface | Every exposed table is queryable from any browser holding a user token | None; browsers cannot query tables |
| RLS | Enforced | Enforced; the connection switches to the user's role in each transaction |
| Cost | Least setup | We manage pooling, and we must set identity correctly |

If identity is not set, the query fails: the login role itself has no table access. Tested in the spike. Supabase Auth, Storage and Realtime are still used. Queries use **Kysely** (typed SQL, types generated from the database); an ORM that owns the schema would fight the hand-written RLS and constraints.

**Residual risk:** SQL injection would be more damaging here than through the Data API, since a session can change its own role. Mitigated by parameterized queries only and a lint ban on raw SQL.

### ADR-3 The organization is in the URL; permissions are read from the database
URLs look like `/lumiere/calendar`. People can belong to several clinics, and two tabs can show two clinics. Putting roles in the login token would be slightly faster, but a dismissed employee would keep access until it expired. Reading them from the database makes suspension effective on the next query.

### ADR-4 Super Admin is an account mode of the same application
*Decided by the owner on 24 Dec 2026 for the MVP, instead of the separate application first proposed.* An account listed in `platform.staff` can switch between clinic mode and platform mode (`/platform`). One person may hold both, with one login.

What stays separate, because it costs nothing now and is hard to add later:
- Platform mode uses its **own database role with no grant on clinic tables**. It sees organization names, status and totals. Being platform staff gives no access to any clinic's customers.
- Platform mode always needs two-factor authentication, checked in the database.
- Its routes, navigation and services share nothing with clinic mode except components.

**Trade-off:** a flaw in the shared web application or a stolen session now affects both modes, where a separate application would contain it. **Revisit** before Phase 7 or when a second person joins platform staff. The boundaries above make the split a move, not a rewrite.

### ADR-5 Postgres refuses double bookings
Practitioners, rooms and equipment are all "bookable resources". Appointments, temporary holds and blocked time all write to one `resource_allocations` table with an exclusion constraint. Two overlapping allocations cannot both commit, whoever made them and however buggy the caller. Calendar availability is a prediction; the constraint is the decision. One function, `app.allocate`, is the only writer. It is the one place where logic lives in SQL by choice, because it must see bookings at branches the caller cannot.

### ADR-6 Transactional outbox connects the modules
Modules publish facts such as `appointment.booked` to an `outbox_events` table in the same transaction as the change. A dispatcher hands them to jobs. Reminders, CRM timelines, workflows and AI alerts subscribe; the booking code does not know they exist. Delivery is at-least-once, so every consumer is idempotent. Built in Phase 2 with its first consumer.

### ADR-7 Trigger.dev for background jobs, behind a thin interface
Used for delays, retries and long AI runs. Job payloads carry identifiers, not customer data, because they are stored by a third party. Workers connect with a role restricted to one organization per transaction; they do not use the secret key that bypasses RLS.

### ADR-8 Channel-independent messaging
A channel adapter turns provider payloads into our own `Conversation` and `Message` types and declares what the channel allows (reply window, templates, media, human-only periods). Inbox, AI and campaigns never see provider formats. Webhooks verify the signature, store the raw event under a unique provider ID, return, and process later.

### ADR-9 AI as a constrained actor
- OpenAI **Responses API** behind an internal `AiProvider` interface. The Assistants API was shut down on 26 Aug 2026 and must not be used.
- Strict tool schemas and structured outputs. The model name is configuration, never a constant in code.
- Prices, availability and policies come only from tool results. A reply containing a price or time that did not come from a tool in that turn is blocked.
- Medical questions are screened by a separate check before the assistant answers, and escalated.
- Consequential actions create a proposal that a person confirms. The confirmation runs under the confirming person's permissions.
- Every call records tokens, cost, model, prompt version and outcome from the first day.
- `store: false` on every request. OpenAI may still hold abuse-monitoring logs for up to 30 days unless it approves zero retention for the account.

### ADR-10 Dynamic rendering by default
Tenant data is not put in shared caches. Caching is added per case, with the organization in the key, when measurements justify it.

## Versions

Latest stable on npm on 24 Dec 2026, with one deliberate exception.

| Package | Version | Note |
|---|---|---|
| Node.js | 22 LTS | |
| next / react | 16.5.3 / 19.3.1 | `proxy.ts` replaces `middleware.ts` |
| **typescript** | **6.0.3**, not 7.1.2 | `typescript-eslint` requires `<6.1.0` |
| eslint | 10.17.0 | ESLint 9 is out of support. `eslint-config-next` still pulls a plugin that needs 9, so Next's own rules, TypeScript and React Hooks rules are configured directly. Accessibility is tested in the browser instead of linted |
| tailwindcss / shadcn | 4.3.5 / 4.24.1 | |
| @supabase/supabase-js / ssr | 2.121.0 / 0.12.7 | Publishable and secret keys, not legacy `anon` / `service_role` |
| kysely / pg | 0.29.10 / 8.23.1 | |
| zod | 4.6.7 | |
| nodemailer | 11.1.0 | Our own emails, over SMTP, so the provider can be chosen at deployment. No dependencies |
| recharts / @xyflow/react | 3.11.3 / 13.1.0 | React Flow from Phase 6 |
| @trigger.dev/sdk / openai | 4.9.10 / 7.82.1 | Phases 2 and 3 |
| vitest / @playwright/test | 5.1.2 / 1.66.1 | |

## Risks

Ordered by how much they could hurt.

| # | Risk | Response |
|---|---|---|
| R1 | **One clinic sees another's data.** Company-ending. | Three independent layers (server check, RLS, composite keys), plus isolation tests generated from the list of tables so a new table cannot be forgotten |
| R2 | **AI gives medical advice or invents a price.** | ADR-9, an evaluation set that must pass before any prompt or model change, and a per-clinic switch from "auto-reply" to "suggest only". New clinics start on "suggest only" |
| R3 | **Meta approval takes longer than the build.** Serving other businesses' WhatsApp and Instagram accounts requires business verification, app review and advanced access. | Start paperwork during Phase 1. Build Phase 3 against a test number |
| R4 | **WhatsApp replies now cost money.** Since 1 Oct 2026, replies within the 24-hour window are charged per message; vendors report 1,000 free a month per number. A chatty AI costs clinics directly. | One complete reply instead of several fragments; record cost per message; clinics own their WhatsApp billing |
| R5 | **WhatsApp policy on health information.** Policy copies restrict telemedicine and health data where law requires stricter handling. | Keep messaging to booking and approved information; review the official policy and take legal advice for the launch country before Phase 3 |
| R6 | **Scope.** Twelve modules is a very large product. | Each phase is usable alone. Pilot with a real clinic from the end of Phase 2 before going wider |
| R7 | **RLS slows as data grows.** | Measured: with 2.1M rows and 1,000 clinics, an explicit branch filter took 2 ms and RLS alone 158 ms. Hence rule 2 in CLAUDE.md |
| R8 | **Indonesian privacy law.** The implementing regulation (GR 33/2026) takes full effect on 16 Jan 2027. Health data is in the law's stricter category, and our data leaves Indonesia. | See SECURITY, Indonesia. Legal review before real customer data |
| R9 | **Time zones and daylight saving** corrupt schedules. | Instants in UTC, opening hours in local time with an IANA zone, tests across clock changes |
| R10 | **Vendor failure** (OpenAI, Meta, Trigger.dev). | Booking, calendar and CRM never depend on them. Queues retry; the inbox still works by hand when AI is down |

R4 and R5 come from search summaries of Meta's and vendors' pages. Meta's own pages could not be opened from the build environment, so **confirm both before Phase 3**.

## Testing

| Level | Tool | Covers |
|---|---|---|
| Database | SQL tests on real Postgres | RLS, constraints, concurrency |
| Domain | Vitest on real Postgres | Rules, permissions, transactions. The database is never mocked |
| End to end | Playwright | Critical journeys, accessibility checks |
| AI | Evaluation set (Phase 3) | Safety, grounding, escalation |

Environments: local (Supabase CLI), preview per pull request with its own database branch, staging, production. Production data never leaves production.

## Sources

[Next.js data security](https://nextjs.org/docs/app/guides/data-security) · [Supabase RLS performance](https://supabase.com/docs/guides/database/postgres/row-level-security-performance) · [Supabase API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) · [OpenAI: migrate to Responses](https://developers.openai.com/api/docs/guides/migrate-to-responses) · [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) · [WhatsApp pricing changes](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages) · [Vonage on the same change](https://api.support.vonage.com/hc/en-us/articles/29982160922268-WhatsApp-Service-Messages-Become-Billable-on-Oct-1-2026-What-You-Need-to-Know) · [WATI on the free allowance](https://www.wati.io/en/blog/whatsapp-service-message-pricing/) · [WhatsApp messaging policy](https://business.whatsapp.com/policy) · [WhatsApp Tech Providers](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers) · [Instagram human agent](https://developers.facebook.com/documentation/development/features-reference/human-agent) · [TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
