# Beauty Clinic OS

Multi-tenant SaaS that beauty and aesthetic clinics use to run their whole business. Authenticated application only: no marketing site, no landing page, no generic chatbot or automation builder.

**Status:** Phase 1 in progress. Pilot market is Indonesia. New session: read `docs/HANDOFF.md` first, then `docs/DEVELOPMENT_PROGRESS.md`.

## Where things are decided

| Question | File |
|---|---|
| What are we building, for whom, in what order | `docs/PRD.md` |
| How the system fits together, decisions and trade-offs | `docs/ARCHITECTURE.md` |
| What each module must do | `docs/FEATURES.md` |
| Tables, constraints, RLS patterns | `docs/DATABASE.md` |
| Tenant isolation, roles, AI and privacy rules | `docs/SECURITY.md` |
| Tokens, type, components, states | `docs/DESIGN_SYSTEM.md`, `docs/design/preview.html` |
| What each module owns and how modules talk | `docs/MODULES.md` |
| Actions, webhooks, errors | `docs/API_SPEC.md` |
| How it is deployed, settings, first deployment | `docs/DEPLOYMENT.md` |
| What is done, tested, incomplete, next | `docs/DEVELOPMENT_PROGRESS.md` |

These files are the source of truth. If code and docs disagree, fix whichever is wrong in the same change. Changing an accepted decision (ADR) needs the owner's agreement first.

## Rules that must not be broken

1. **Every tenant table** has `organization_id`, RLS enabled, a policy per role that uses it, composite foreign keys to its parents, and isolation tests. All in the migration that creates it.
2. **Every query also filters by organization or branch explicitly.** RLS is the safety net, not the filter. Without the explicit filter Postgres scans every tenant's rows.
3. **Server Actions and Route Handlers authorize themselves.** They are public endpoints. A check in a page, layout or `proxy.ts` does not protect them.
4. **All database access goes through `withUser` or `withPlatform` (and `withWorker` from Phase 2)** in `packages/db`. Nothing else opens a connection. The Supabase secret key is used only for Auth administration, in one server-only file.
5. **Only `app.allocate` writes `resource_allocations`.** Nothing else decides whether a slot is free.
6. **AI tools call the same domain services as people do**, with their own permission set. A model's output is never trusted as a price, an available slot or an authorization.
7. **AI never diagnoses, judges medical suitability or gives medical advice.** Those messages go to a person.
8. **No raw string SQL** built from input. `sql.raw` is lint-banned.
9. **No fake functionality.** No button without behaviour, no invented numbers. A feature that is not built is not in the navigation.
10. **"Done" means tested against a real database**, with loading, empty and error states, and recorded in `DEVELOPMENT_PROGRESS.md`.

## Conventions

- Strict TypeScript, Zod at every external boundary, business logic in `packages/domain`, never in React components.
- Money is an integer in the currency's minor unit plus an ISO currency code. Instants are `timestamptz`. Opening hours are local wall time plus the branch's IANA time zone.
- Permission keys are `area.verb` (`appointments.write`). Check permissions, never role names.
- SQL migrations are written by hand and are never edited after they reach a shared environment.
- User-facing text goes through the message catalogue. No literals in components.
- Stay on TypeScript 6.0.x until `typescript-eslint` accepts newer (see ARCHITECTURE, Versions).
- The interface is Indonesian by default, with English available. Code, comments and docs are in English.

## Commands

```
pnpm install
pnpm db:start       # local Supabase: Postgres, Auth, pooler, test mailbox (needs Docker)
pnpm env:local      # writes apps/web/.env.local for the local Supabase
pnpm dev
pnpm check          # types, lint, tests; the tests need db:start
pnpm e2e            # builds, then runs the browser tests; set CHROMIUM_PATH to use an installed browser
pnpm db:reset       # rebuild the local database from the migrations
pnpm db:types       # regenerate types after changing a migration
```

The local mailbox is at http://127.0.0.1:54324. `docs/spikes/run.sh` still holds the booking proof for Phase 2.
