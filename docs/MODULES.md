# Modules

Status: **identity and tenancy in progress** (database done), others not started. What each module must do is in `FEATURES.md`. A module owns its tables: other modules read through its service and react to its events, never by writing to its tables.

| Module | Phase | Owns | Publishes (examples) | Reacts to |
|---|---|---|---|---|
| Identity and tenancy | 1 | organizations, branches, members, roles, invitations, audit | `member.joined`, `branch.created` | |
| Treatment catalogue | 2 | treatments, prices, requirements | `treatment.updated` | |
| Resources and availability | 2 | practitioners, rooms, equipment, hours | `schedule.changed` | |
| C. Appointments | 2 | appointments, allocations, holds, waitlist | `appointment.booked`, `.rescheduled`, `.cancelled`, `.completed`, `.no_show`, `hold.expired` | `schedule.changed` |
| D. CRM | 2 | customers, notes, tags, consent, timeline | `customer.created`, `consent.withdrawn` | appointments, messages, payments |
| A. Dashboard | 2 | nothing; reads other modules | | |
| Messaging | 3 | channels, conversations, messages, templates | `message.received`, `conversation.escalated` | reminders, campaigns |
| B. AI receptionist | 3 | AI runs, proposals, approved knowledge | `ai.handoff_requested`, `lead.qualified` | `message.received` |
| E. Sales and leads | 4 | leads, stages, packages, memberships | `lead.created`, `lead.converted` | `message.received`, `hold.expired`, `appointment.booked` |
| F. Marketing | 4 | segments, campaigns, suppressions | `campaign.sent` | `consent.withdrawn`, `appointment.completed` |
| G. Staff | 5 | staff profiles, shifts, leave | `shift.changed` | appointments |
| H. Inventory | 5 | items, stock movements, suppliers, orders | `stock.low` | `appointment.completed` |
| Finance and transactions | 2 (payments), 5 | payments, refunds, expenses | `payment.received`, `refund.issued` | `appointment.completed`, `package.sold` |
| I. Administration | 5 | tasks, checklists, documents, approvals, incidents | `task.overdue`, `approval.requested` | most modules |
| J. Workflows | 6 | workflows, versions, executions | `workflow.failed` | any event |
| K. AI operations manager | 6 | insights | `insight.created` | reads all modules within the asker's permissions |
| L. Super Admin | 7 (mode and clinic list: 1) | platform staff, plans, subscriptions, usage totals, support grants | `subscription.changed` | `usage_events` |

## Notes that affect design early

**A. Dashboard.** Every metric has one written definition (for example, whether revenue counts completed visits or payments received) shared by dashboard, reports and AI. A card appears only when its data is real.

**B. AI receptionist.** Tools: look up treatments and prices, find availability, hold a slot, book, reschedule, cancel within clinic rules, update contact details, qualify lead, hand off. All call the same services as staff. New clinics start in "suggest only" mode, where staff approve each reply.

**C. Appointments.** Status flow: `pending → confirmed → checked_in → in_progress → completed`, with `cancelled` and `no_show` as exits. A temporary hold is not an appointment yet. Appointments store the price at booking, so later price changes do not rewrite history.

**D. CRM.** The timeline is built from events, so each new module enriches it without CRM changes.

**E. Leads.** A lead refers to a customer record from the start; conversion changes a status and never copies data. Abandoned booking recovery is `hold.expired` without `appointment.booked`.

**F. Marketing.** Consent and suppression are checked for each recipient at the moment of sending.

**H. Inventory.** Stock is the sum of movements, never an edited number.

**J. Workflows.** Not a generic builder: triggers and actions are clinic events and clinic operations. Published versions are immutable, and running executions finish on the version they started with. Loop protection and a per-clinic run limit exist from the first version.

**L. Super Admin.** Entitlements are checked in domain services through one function, `can_use(feature)`, available from Phase 3 so that features are not retrofitted.
