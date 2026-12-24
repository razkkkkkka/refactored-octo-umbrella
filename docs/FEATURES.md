# Feature specification

The owner's Full Product Specification v1.0 (received 24 Dec 2026), condensed into requirements and mapped to phases. The owner confirmed that it ends in section 7, after "Timestamps".

`PRD.md` says why and in what order, `MODULES.md` says which module owns what, and this file says what each module must do.

## Changes this specification makes to the earlier plan

| Topic | Before | Now |
|---|---|---|
| Starting roles | Owner, Admin, Branch manager, Receptionist, Practitioner, Marketer | Owner, Admin, Manager, Receptionist, Therapist, Finance, Marketing |
| Appointment statuses | Seven of our own | Pending, Confirmed, Checked-in, In progress, Completed, Cancelled, No-show |
| Finance | Expenses under administration | A module of its own (10): transactions, expenses, reports |
| Deposits | Open question | A treatment can require one. Staff record it in Phase 2; online payment follows the payment provider |
| Plans | Unspecified | Starter, Growth, Enterprise, with every limit configurable by Super Admin |
| Group and recurring appointments | Not mentioned | Optional. Group: one booked session with several customers, so the double-booking rule still holds |

## Where the specification needs care

- **"AI helps customers choose a treatment."** It may describe and compare approved treatments. It may not judge whether one is suitable for a person's skin, condition or health; that goes to staff. This is rule 1 in the PRD.
- **Navigation.** The full menu is the destination. A menu item appears when its module works, never before.
- **"Reviews & Feedback"** is in the menu without a module description. Assumed: review requests (6) and customer feedback on staff (8). To confirm.
- **Real-time dashboard.** Queries run on live data when the page opens and refresh periodically. Live push is used only for the inbox and calendar.
- **Export and deletion of customer data** follow the clinic's policy and Indonesian law (see SECURITY).

## Layout and shared behaviour

Desktop first, responsive. Collapsible sidebar, top bar, clinic and branch switcher, global search, notification centre, profile menu.

| Group | Items |
|---|---|
| Overview | Dashboard |
| Customer management | Inbox, Customers, Leads, Sales pipeline |
| Clinic operations | Appointments, Calendar, Treatments, Practitioners, Staff, Inventory |
| Growth and marketing | Campaigns, Customer segments, Automations, Reviews and feedback |
| Business management | Transactions, Expenses, Reports, Tasks |
| Intelligence | AI operations manager, Analytics |
| Settings | Clinic profile, Branches, Team and permissions, Integrations, Notification settings, Subscription and billing |

Super Admin has its own dashboard and navigation (platform mode).

- **Global search:** customers, leads, appointments, treatments, transactions, staff. Results respect permission and clinic.
- **Notifications:** new booking, reminder, cancellation, new customer, new lead, unanswered conversation, low stock, payment received, pending approval, workflow failure.
- **Every module:** loading, empty, error and success states, validation, search, filters, sorting, pagination.

## Modules

### 01 Executive dashboard (Phase 2, grows with each phase)
- Cards: total revenue, appointments, new customers, returning customers, booking conversion, cancellation rate, no-show rate, average transaction value.
- Charts: revenue over time, appointment trend, new and returning customers, revenue by treatment and by branch, staff performance, booking sources.
- Operations: today's appointments, pending confirmations, unassigned appointments, unanswered conversations, leads to follow up, low stock, outstanding payments.
- Filters: today, yesterday, last 7 and 30 days, this and last month, custom range, branch.
- AI insights come from actual data, never assumption.

### 02 AI receptionist and unified inbox (Phase 3)
- Channels: WhatsApp, Instagram, website booking or chat if needed. One inbox.
- Left: conversations with customer, channel, last message, time, unread, status. Middle: history, composer, attachments, AI indicator, human reply, internal notes. Right: customer, tags, appointment history, lead status, notes, quick actions.
- AI can: answer FAQs; explain approved treatments, prices and durations; give availability; book, reschedule and cancel within the rules; collect details; recognise new and existing customers and leads; follow up; hand over.
- Knowledge base per clinic, never mixed between clinics: treatments, prices, FAQs, hours, branches, booking and cancellation policies, promotions, approved aftercare.
- Owner controls: on or off, working hours, personality, language, handover rules, approved sources, automatic booking, escalation conditions.
- Handover: when unsure or asked, the conversation becomes **Human required**, the receptionist is notified, the AI pauses and staff take over.
- Analytics: conversations, resolution rate, handover rate, response time, bookings from conversations.

### 03 Appointments and booking (Phase 2)
- Views: day, week, month, practitioner, branch, room.
- An appointment has customer, treatment, practitioner, branch, start, end, duration, room, equipment, source, payment status, status, internal notes.
- The engine checks practitioner, duration, branch hours, room, equipment, existing appointments, restrictions, buffers and holds.
- Flow: choose treatment, see times, choose, hold, confirm or pay deposit, booked, calendar updated, customer notified.
- Also: reschedule, cancel, waitlist, walk-in, reminders, post-treatment follow-up; recurring and group appointments if needed.
- The engine is the only source of truth. Nothing creates an appointment around it.

### 04 CRM (Phase 2)
- Profile: name, phone, email, date of birth if needed, customer ID, first and last visit, total appointments, total spending, preferred branch, source, tags, consent.
- Timeline: conversations, appointments created and completed, payments, treatments, follow-ups, campaign interactions, notes.
- Segments: new, returning, VIP, inactive, upcoming appointment, cancelled, needs follow-up.
- Actions: book, message, note, tag, assign staff, view conversation and transactions, export with permission.
- Correction and deletion requests are supported.

### 05 Leads and pipeline (Phase 4)
- Sources: WhatsApp, Instagram, website, walk-in, referral, advertisement, manual.
- Stages: New lead, Contacted, Interested, Consultation required, Booking offered, Booked, Converted, Lost.
- A lead has contact, source, interested treatment, assigned staff, status, estimated value, last interaction, next follow-up, conversation history.
- Drag-and-drop board (with a keyboard alternative), assignment, reminders, notes, conversion, lost reason, source analytics.
- Automatic: a new inquiry creates a lead, matches an existing customer, assigns and notifies; an unattended lead creates a task and notifies.

### 06 Marketing (Phase 4)
- Campaigns: promotion, birthday, reactivation, new treatment, event, review request. Fields: name, audience, channel, message, schedule, status.
- Audiences such as visited in 30 days, not seen for 90 days, bought a treatment, has an upcoming appointment.
- Analytics: sent, delivered, failed, clicked where available, replies, attributed bookings.
- Only customers with consent. Opt-out handled. Frequency limits and channel rules respected.

### 07 Treatments and services (Phase 2; packages and memberships Phase 4)
- Treatment: name, description, category, price, duration, buffer, required qualifications, room and equipment, deposit, active or not.
- Example categories: facial, skin, laser, body, hair, aesthetic.
- Packages: price, sessions, expiry, sessions used and left. Memberships: plan, benefits, validity, renewal, usage. Every transaction is recorded.

### 08 Staff and practitioners (practitioners and hours Phase 2, rest Phase 5)
- Staff: name, contact, role, branches, employment status, schedule, permissions.
- Practitioner: specialization, qualifications, treatments, availability, appointment history.
- Scheduling: hours, breaks, days off, holidays, shifts, leave.
- Performance: appointments, completed treatments, cancellation rate, attributed revenue, feedback. Clinic revenue and personal commission are never mixed.

### 09 Inventory (Phase 5)
- Overview: products, low and out of stock, recent movements, value where cost is known.
- Product: name, SKU, category, supplier, cost, selling price, quantity, minimum, branch.
- Movements: in, out, adjustment, transfer between branches, damaged.
- Purchase orders: supplier, products, quantity, cost, expected delivery, receiving status.
- Below minimum: alert, notify manager, create purchase task if enabled.

### 10 Finance and transactions (payments recorded Phase 2, rest Phase 5)
- Transactions: appointment payments, packages, memberships, product sales, refunds, deposits, outstanding balances.
- Expenses: category, description, amount, branch, date, attachment, approval.
- Reports: revenue, payments received, outstanding, refunds, expenses; revenue by branch, treatment and payment method.
- **Revenue, cash received, outstanding balance and profit are four different numbers** and are always labelled as such. Total transactions is never called profit.

### 11 Tasks and administration (Phase 5)
- Task: title, description, assignee, due date, priority, status, branch. Categories: customer follow-up, appointment preparation, inventory, administration, finance, maintenance.
- Checklists: opening, closing, room preparation, equipment, daily cleaning.
- Approvals for expenses, purchase orders, refunds and discounts, recording who asked and who approved.

### 12 Automation studio (Phase 6)
- React Flow canvas. Triggers: new lead, new customer, appointment booked, confirmed, cancelled or completed, payment received, low stock.
- Conditions: customer type, branch, treatment, appointment, payment and lead status, time. Actions: WhatsApp message, notification, task, assign staff, update CRM, follow-up, tag. Control: delay, if/else, branch, wait, end.
- Execution history: ID, workflow, trigger, time, status, failed step, error.
- Idempotent, retried, logged, versioned, isolated per clinic, and run by background jobs, never inside a web request.

### 13 AI operations manager (Phase 6)
- For owners and managers, separate from the receptionist. Answers questions such as today's performance, tomorrow's appointments, leads to follow up, busiest branch, popular treatments, unresolved conversations, overdue tasks.
- Daily and operational summaries, insight on leads, appointments and revenue, workflow recommendations, task creation with approval.
- Uses authorised tools and actual data, never invents numbers, never exceeds the asker's permissions, and needs authorisation for anything affecting customers, money or schedules.

### 14 Super Admin (mode and clinic list Phase 1, rest Phase 7)
- Overview: organizations, active and trial subscriptions, monthly recurring revenue, churn, AI and messaging usage, platform health.
- Organizations: view, create, suspend, manage subscription, see status and usage.
- Plans: Starter (basic CRM, appointments, limited staff, basic dashboard); Growth (advanced CRM, AI receptionist, marketing and workflow automation, advanced analytics); Enterprise (multi-branch, advanced automation and AI, custom permissions, priority support). Limits are configuration, never code.
- Usage: AI, WhatsApp, Instagram, storage, active users, workflow executions.
- Platform roles, audit logs, logging of sensitive actions.

## How modules affect each other

| Event | Reaches |
|---|---|
| New WhatsApp inquiry | Inbox, CRM, leads |
| New appointment | Calendar, CRM, notifications |
| Appointment completed | CRM, transactions, follow-up |
| Payment received | Finance, dashboard |
| New customer | CRM, analytics |
| Low stock | Inventory, tasks, notifications |
| New lead | Pipeline, CRM |
| Workflow triggered | Automation, notifications |
| New branch | Organization, permissions, settings |

Implemented with the outbox in ADR-6, kept as simple as the current phase needs.
