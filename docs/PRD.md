# Product requirements

Status: **accepted, 24 Dec 2026**. This restates the owner's brief; nothing in the brief was dropped. Additions and open questions are marked.

## Vision

One application a beauty clinic runs on. A booking knows about the room, the practitioner, the stock it consumes, the reminder it triggers and the revenue it produces. The value is in those links, not in the length of the feature list.

**Quality bar:** premium, reliable, secure, scalable to thousands of clinic organizations.

## Who uses it

| Person | Needs most | Typical device |
|---|---|---|
| Owner | Today's performance, exceptions, trust in the numbers | Phone, laptop |
| Branch manager | Schedule, staff, stock, open problems at their branch | Laptop |
| Receptionist | Calendar and inbox, all day, fast, one-handed interruptions | Desktop |
| Practitioner | Their own day, the customer in front of them | Tablet, phone |
| Marketer | Segments, campaigns, results | Laptop |
| Platform owner | Tenants, subscriptions, usage, health | Desktop, in platform mode of the same application |

Clinic customers never log in here in the current scope. They reach the clinic through messaging, and later through a booking interface.

## In scope

| | Module | Phase |
|---|---|---|
| A | Executive dashboard | 2 |
| B | AI receptionist | 3 |
| C | Appointment management and booking engine | 2 |
| D | CRM and customer intelligence | 2 |
| E | Sales and leads, packages, memberships | 4 |
| F | Marketing automation | 4 |
| G | Staff management | 5 (practitioners and working hours: 2) |
| H | Inventory | 5 |
| I | Clinic administration | 5 |
| J | Visual workflow automation | 6 |
| K | AI operations manager | 6 |
| L | Super Admin | 7 (mode switch and clinic list: 1) |

What each module must do is in `FEATURES.md`; ownership and events are in `MODULES.md`.

## Out of scope

Public marketing site, landing page, website builder, generic chatbot platform, generic automation builder.

Recommended additions to this list, **to confirm**:
- **Medical records.** Treatment history records what was done, when and by whom. Clinical charts, prescriptions and diagnoses bring in medical-records law and need a separate decision.
- **Statutory accounting and payroll.** We record expenses and export.

## Rules the product must respect

1. The AI may explain clinic-approved treatment information, prices and availability. It may not diagnose or judge medical suitability; it hands those conversations to a person.
2. The booking engine is the only authority on availability, for staff, AI, walk-ins and workflows alike.
3. Marketing messages need recorded consent, and opting out takes effect before the next send.
4. AI actions with real consequences need a person's confirmation. "Consequential" means: messages to more than one customer, refunds or price changes, deletions, staff schedule changes, and activating a workflow.
5. Sensitive information is collected only when needed and is visible only to roles that need it.

## Sequencing issues in the brief

Three places where the phase order needs a small adjustment. None changes the product.

| Issue | Proposal |
|---|---|
| Automated reminders are part of appointments (Phase 2), but messaging arrives in Phase 3 and workflows in Phase 6. | Phase 2 records the event and computes when a reminder is due. Email reminders ship in Phase 2, WhatsApp in Phase 3. In Phase 6 the built-in reminders become workflow templates. |
| The dashboard (Phase 2) lists lead conversion and AI insights, which need Phases 3, 4 and 6. | The dashboard shows only cards that have real data behind them and gains cards as modules land. No placeholders. |
| Usage metering is Phase 7, but AI and messaging start costing money in Phase 3. | Usage events are recorded from the first AI call and first message in Phase 3. Phase 7 adds plans, limits and billing on top. |

## Markets

**Indonesia first, as a pilot; other countries after the pilot works.** Decided 24 Dec 2026.

| | Pilot | Built so that going global needs no rewrite |
|---|---|---|
| Language | Indonesian by default, English available | All text in a message catalogue |
| Currency | Rupiah, shown without decimals (`Rp1.250.000`) | Currency stored with every amount |
| Time | WIB, WITA and WIT; a clinic may span them | IANA time zone per branch |
| Phone | Indonesian numbers typed as `08...` | Stored in international format |
| Payments | QRIS, bank transfer and e-wallets through a local provider. Midtrans and Xendit to be compared | Provider behind an interface |
| Hosting | Tokyo (`ap-northeast-1`), decided by the owner on 24 Dec 2026 | Farther from Indonesia than Singapore, which was recommended. The application server must run in Tokyo too, next to the database, so that only one trip per page is long |

## Open questions

| # | Question | Needed by | Working assumption |
|---|---|---|---|
| Q2 | Can staff at one branch see customers of another branch of the same clinic? | Phase 2 | Yes: one customer directory per clinic, with sensitive notes restricted |
| Q3 | Who creates clinic workspaces during the pilot? | Built in 1.4 | Self-service after sign-up. The switch for sign-up by invitation only is built (1.6) and off. It lets in invited members of existing clinics; while it is on, a new clinic's owner has no way in |
| Q4 | Who pays WhatsApp fees? | Phase 3 | Each clinic connects and pays for its own WhatsApp Business account |
| Q5 | Are clinical records in scope? | Phase 2 | No |
| Q6 | Must deposits be payable online during the pilot? | Phase 2 | No: a treatment can require a deposit and staff record it (FEATURES, 07) |
| Q7 | Is there a real clinic to pilot with? | Phase 2 | Without one, booking rules are our guess |

## How we will know it works

Targets to confirm with a pilot clinic: a receptionist books a known customer in under 30 seconds; zero double bookings; the calendar's day view opens in under 1 second at the 75th percentile; every AI-quoted price and slot matches the database.
