# Product specification v1.0 (owner's text)

> Supplied by the owner on 24 Dec 2026 and kept as written, in Indonesian. How it maps to phases, and where it differs from the first brief, is in `PRD.md`.
> The text received ends in section 7, after "Timestamps."; the rest is still to come.

---

BEAUTY CLINIC OS

Full Product Specification — Version 1.0

---

1. PRODUCT OVERVIEW

Nama produk

Beauty Clinic OS

Product category

AI-Powered Beauty Clinic Management & Automation SaaS.

Product vision

Membangun sebuah operating system khusus untuk beauty clinic yang mengintegrasikan seluruh aktivitas bisnis dalam satu platform.

Platform ini harus memungkinkan pemilik klinik mengelola hampir seluruh kegiatan operasional tanpa harus berpindah-pindah aplikasi.

Contoh:

Customer bertanya melalui WhatsApp.

AI menjawab pertanyaan customer.

AI membantu customer memilih treatment berdasarkan informasi yang telah disetujui klinik.

AI mengecek ketersediaan jadwal.

Customer melakukan booking.

Sistem otomatis membuat appointment.

Customer menerima konfirmasi.

Receptionist bisa melihat appointment di dashboard.

Customer masuk ke CRM.

Setelah treatment selesai, sistem menjadwalkan follow-up.

Owner dapat melihat revenue dan performa klinik melalui dashboard.

Semua proses tersebut harus terintegrasi.

Target market

1. Small beauty clinics.

2. Medium beauty clinics.

3. Large beauty clinics.

4. Multi-branch beauty clinic chains.

5. Aesthetic clinics dengan berbagai practitioner dan treatment.

Business model

Subscription-based SaaS.

Klinik membayar biaya berlangganan berdasarkan paket dan fitur yang tersedia.

---

2. SYSTEM ARCHITECTURE

Sistem memiliki tiga lapisan utama.

A. Platform Layer

Dikelola oleh pemilik Beauty Clinic OS.

Fungsinya:

Mengelola seluruh klinik yang berlangganan.

Mengelola subscription.

Mengatur paket.

Mengawasi penggunaan AI.

Mengelola integrasi.

Melihat performa keseluruhan platform.

B. Clinic Workspace

Setiap klinik mempunyai workspace sendiri.

Contohnya:

Clinic A:

Jakarta Branch.

Bandung Branch.

Surabaya Branch.

Clinic B:

One branch.

Separate employees.

Separate customers.

Semua data harus terisolasi.

C. User Layer

Pengguna dalam setiap klinik:

Role	Fungsi

Owner	Mengelola seluruh bisnis
Admin	Mengelola operasional
Manager	Mengawasi cabang dan staff
Receptionist	Mengelola customer dan booking
Therapist	Melihat jadwal dan tugas treatment
Finance	Mengelola transaksi dan laporan
Marketing	Mengelola leads dan campaigns

Role harus bisa dikustomisasi berdasarkan permission.

---

3. COMPLETE APPLICATION NAVIGATION

Ini adalah struktur utama dashboard.

Sidebar Navigation

OVERVIEW

Dashboard

CUSTOMER MANAGEMENT

Inbox

Customers

Leads

Sales Pipeline

CLINIC OPERATIONS

Appointments

Calendar

Treatments

Practitioners

Staff

Inventory

GROWTH & MARKETING

Campaigns

Customer Segments

Automations

Reviews & Feedback

BUSINESS MANAGEMENT

Transactions

Expenses

Reports

Tasks

INTELLIGENCE

AI Operations Manager

Analytics

SETTINGS

Clinic Profile

Branches

Team & Permissions

Integrations

Notification Settings

Subscription & Billing

Super Admin memiliki dashboard dan navigasi terpisah.

---

4. MODULE SPECIFICATIONS

MODULE 01 — EXECUTIVE DASHBOARD

Dashboard merupakan halaman utama setelah user login.

Tujuannya memberikan gambaran kondisi bisnis secara real-time atau mendekati real-time.

Dashboard cards

1. Total Revenue.

2. Total Appointments.

3. New Customers.

4. Returning Customers.

5. Booking Conversion Rate.

6. Cancellation Rate.

7. No-show Rate.

8. Average Transaction Value.

Dashboard charts

Revenue over time.

Appointment trends.

New vs returning customers.

Revenue by treatment.

Revenue by branch.

Staff performance.

Booking source distribution.

Operational overview

Tampilkan:

Today's appointments.

Pending confirmations.

Unassigned appointments.

Unanswered conversations.

Leads requiring follow-up.

Low inventory alerts.

Outstanding payments.

Filters

Today.

Yesterday.

Last 7 days.

Last 30 days.

This month.

Last month.

Custom date range.

Branch selector.

AI Insights

Contoh:

"Your appointment bookings have increased compared to the previous period."

"Several leads have not received follow-up."

"Some appointments are still awaiting confirmation."

AI harus menggunakan data aktual, bukan membuat insight berdasarkan asumsi.

---

MODULE 02 — AI RECEPTIONIST & UNIFIED INBOX

Ini salah satu fitur terpenting produk.

Tujuannya menggantikan pekerjaan customer service yang repetitif dan membantu receptionist bekerja lebih efisien.

Supported channels

WhatsApp.

Instagram Direct Messages.

Website booking/chat interface jika diperlukan.

Semua percakapan harus masuk ke satu Unified Inbox.

Inbox interface

Layout:

Left panel

Conversation list.

Customer name.

Channel.

Last message.

Time.

Unread indicator.

Conversation status.

Middle panel

Chat history.

Message composer.

Attachment support.

AI response indicator.

Human reply.

Internal notes.

Right panel

Customer information.

Customer tags.

Appointment history.

Lead status.

Customer notes.

Quick actions.

AI Receptionist capabilities

AI harus mampu:

1. Menjawab FAQ.

2. Menjelaskan treatment.

3. Menjelaskan harga yang telah disetujui klinik.

4. Menjelaskan durasi treatment.

5. Memberikan informasi jadwal.

6. Membantu booking.

7. Membantu reschedule.

8. Membantu cancellation sesuai aturan.

9. Mengumpulkan informasi customer.

10. Mengidentifikasi customer baru.

11. Mengidentifikasi customer lama.

12. Mengidentifikasi leads.

13. Melakukan follow-up sesuai aturan.

14. Mentransfer percakapan ke receptionist.

Knowledge Base

Clinic dapat memasukkan:

Treatment descriptions.

Price lists.

FAQs.

Operating hours.

Branch information.

Booking policies.

Cancellation policies.

Promotions.

Approved aftercare information.

AI harus menggunakan knowledge base milik klinik yang sedang aktif.

Jangan pernah mencampur knowledge base antar-klinik.

AI controls

Clinic owner harus dapat mengatur:

AI enabled/disabled.

AI working hours.

AI personality.

Response language.

Human handover rules.

Approved knowledge sources.

Automatic booking permissions.

Escalation conditions.

Human handover

Jika AI tidak yakin atau customer meminta manusia:

Conversation berubah menjadi Human Required.

Receptionist menerima notifikasi.

AI berhenti menjawab sementara sesuai aturan handover.

Staff dapat mengambil alih percakapan.

AI analytics

Total AI conversations.

AI resolution rate.

Human handover rate.

Average response time.

Booking conversion from conversations.

---

MODULE 03 — APPOINTMENT & BOOKING MANAGEMENT

Modul ini merupakan inti operasional klinik.

Appointment calendar

Tampilan:

Day view.

Week view.

Month view.

Practitioner view.

Branch view.

Room view.

Appointment information

Setiap appointment memiliki:

Customer.

Treatment.

Practitioner.

Branch.

Date.

Start time.

End time.

Duration.

Room.

Equipment.

Booking source.

Payment status.

Appointment status.

Internal notes.

Appointment statuses

Pending.

Confirmed.

Checked-in.

In Progress.

Completed.

Cancelled.

No-show.

Booking engine

Sistem harus memeriksa:

Practitioner availability.

Treatment duration.

Branch working hours.

Room availability.

Equipment availability.

Existing appointments.

Booking restrictions.

Buffer time.

Temporary booking holds.

Booking workflow

1. Customer memilih treatment.

2. Sistem mencari jadwal tersedia.

3. Customer memilih waktu.

4. Sistem membuat temporary hold bila diperlukan.

5. Customer menyelesaikan langkah konfirmasi atau deposit sesuai kebijakan.

6. Booking dikonfirmasi.

7. Appointment masuk ke database.

8. Kalender diperbarui.

9. Customer menerima notifikasi.

Additional features

Reschedule.

Cancellation.

Waitlist.

Walk-in.

Recurring appointments jika diperlukan.

Group appointments jika didukung treatment.

Appointment reminders.

Post-treatment follow-up.

Important engineering rule

Booking engine harus menjadi satu-satunya sumber kebenaran jadwal.

AI, receptionist, dan booking interface tidak boleh membuat appointment dengan melewati validasi booking engine.

Gunakan transaksi database, unique constraints, locking atau mekanisme concurrency yang sesuai untuk mencegah double booking.

---

MODULE 04 — CRM & CUSTOMER INTELLIGENCE

Setiap customer harus memiliki satu profil terpusat.

Customer profile

Full name.

Phone number.

Email.

Date of birth jika diperlukan.

Customer ID.

First visit.

Last visit.

Total appointments.

Total spending.

Preferred branch.

Customer source.

Customer tags.

Consent status.

Customer timeline

Tampilkan seluruh aktivitas:

New conversation.

Appointment created.

Appointment completed.

Payment received.

Treatment history.

Follow-up sent.

Campaign interaction.

Internal notes.

Customer segmentation

Contoh segmen:

New customers.

Returning customers.

VIP customers.

Inactive customers.

Customers with upcoming appointments.

Customers who cancelled.

Customers requiring follow-up.

Customer actions

Create appointment.

Send message.

Add note.

Add tag.

Assign staff.

View conversation.

View transactions.

Export data sesuai permission.

Sediakan mekanisme koreksi data dan permintaan penghapusan data sesuai kebijakan privasi yang berlaku.

---

MODULE 05 — LEAD MANAGEMENT & SALES PIPELINE

Tujuannya membantu klinik mengubah inquiry menjadi customer yang benar-benar melakukan booking.

Lead sources

WhatsApp.

Instagram.

Website.

Walk-in.

Referral.

Advertisement.

Manual entry.

Pipeline stages

1. New Lead.

2. Contacted.

3. Interested.

4. Consultation Required.

5. Booking Offered.

6. Booked.

7. Converted.

8. Lost.

Lead profile

Name.

Contact.

Source.

Interested treatment.

Assigned staff.

Lead status.

Estimated value.

Last interaction.

Next follow-up.

Conversation history.

Features

Drag-and-drop pipeline.

Lead assignment.

Follow-up reminders.

Lead notes.

Conversion tracking.

Lost reason.

Lead source analytics.

Automation examples

Ketika ada inquiry baru:

Create lead.

Match existing customer.

Assign lead.

Notify receptionist.

Ketika lead belum ditindaklanjuti:

Create follow-up task.

Notify assigned staff.

---

MODULE 06 — MARKETING AUTOMATION

Modul untuk mengelola komunikasi marketing kepada customer.

Campaign types

Promotional campaigns.

Birthday campaigns.

Reactivation campaigns.

New treatment announcements.

Special event campaigns.

Review requests.

Campaign builder

Fields:

Campaign name.

Target audience.

Channel.

Message.

Schedule.

Status.

Customer segments

Contoh:

Customers who visited in the last 30 days.

Customers who have not visited in 90 days.

Customers who purchased a specific treatment.

Customers who have upcoming appointments.

Campaign analytics

Sent.

Delivered.

Failed.

Clicked, jika channel menyediakan data tersebut.

Replies.

Bookings attributed.

Compliance

Marketing hanya boleh dikirim kepada customer dengan consent yang sesuai.

Sediakan unsubscribe/opt-out handling.

Jangan mengirim pesan berlebihan atau melanggar aturan platform messaging.

---

MODULE 07 — TREATMENT & SERVICE MANAGEMENT

Modul untuk mengelola semua layanan klinik.

Treatment catalog

Setiap treatment mempunyai:

Treatment name.

Description.

Category.

Price.

Duration.

Buffer time.

Required practitioner qualifications.

Required room.

Required equipment.

Deposit requirement.

Active/inactive status.

Treatment categories

Contoh:

Facial.

Skin Treatment.

Laser Treatment.

Body Treatment.

Hair Treatment.

Aesthetic Treatment.

Package management

Treatment packages.

Package pricing.

Number of sessions.

Expiration rules.

Session usage.

Remaining sessions.

Membership management

Membership plans.

Membership benefits.

Validity period.

Renewal.

Usage history.

Semua transaksi paket dan membership harus tercatat dengan benar.

---

MODULE 08 — STAFF & PRACTITIONER MANAGEMENT

Staff profiles

Name.

Contact information.

Role.

Branch assignment.

Employment status.

Working schedule.

Permissions.

Practitioner management

Tambahan:

Specialization.

Treatment qualifications.

Treatment assignment.

Availability.

Appointment history.

Scheduling

Working hours.

Break times.

Days off.

Holidays.

Shift management.

Leave management.

Performance analytics

Total appointments.

Completed treatments.

Cancellation rate.

Revenue attribution.

Customer feedback.

Pastikan perhitungan performa mengikuti definisi bisnis yang jelas dan tidak mencampur omzet klinik dengan komisi pribadi.

---

MODULE 09 — INVENTORY MANAGEMENT

Inventory dashboard

Total products.

Low-stock items.

Out-of-stock items.

Recent stock movements.

Inventory value jika data biaya tersedia.

Product management

Product name.

SKU.

Category.

Supplier.

Cost.

Selling price jika relevan.

Stock quantity.

Minimum stock.

Branch.

Stock movements

Stock in.

Stock out.

Stock adjustment.

Transfer between branches.

Damaged goods.

Purchase orders

Create purchase order.

Supplier selection.

Product selection.

Quantity.

Purchase cost.

Expected delivery.

Receiving status.

Automation

Jika stok berada di bawah minimum:

Create low-stock alert.

Notify manager.

Create purchase task jika diaktifkan.

---

MODULE 10 — FINANCE & TRANSACTIONS

Modul ini mencatat aktivitas keuangan operasional klinik.

Transactions

Appointment payments.

Package purchases.

Membership purchases.

Product sales.

Refunds.

Deposits.

Outstanding balances.

Payment methods

Disesuaikan dengan payment provider dan metode yang didukung klinik.

Expense management

Expense category.

Description.

Amount.

Branch.

Date.

Attachment.

Approval status.

Financial reports

Revenue.

Payments received.

Outstanding payments.

Refunds.

Expenses.

Revenue by branch.

Revenue by treatment.

Revenue by payment method.

Penting: bedakan revenue, cash received, outstanding balances, dan profit. Jangan menyebut total transaksi sebagai profit.

---

MODULE 11 — TASKS & ADMINISTRATION

Task management

Task title.

Description.

Assigned staff.

Due date.

Priority.

Status.

Branch.

Task categories

Customer follow-up.

Appointment preparation.

Inventory.

Administration.

Finance.

Maintenance.

Operational checklist

Contoh:

Opening checklist.

Closing checklist.

Room preparation.

Equipment checks.

Daily cleaning checklist.

Approval system

Untuk aktivitas tertentu:

Expense approval.

Purchase order approval.

Refund approval.

Discount approval.

Semua approval harus mencatat siapa yang meminta dan menyetujui.

---

MODULE 12 — VISUAL AUTOMATION STUDIO

Ini salah satu fitur pembeda produk.

Buat visual workflow editor menggunakan React Flow.

Interface

Canvas dengan node yang bisa dihubungkan.

Node categories:

TRIGGERS

New lead.

New customer.

Appointment booked.

Appointment confirmed.

Appointment cancelled.

Appointment completed.

Payment received.

Inventory low.

CONDITIONS

Customer type.

Branch.

Treatment.

Appointment status.

Payment status.

Lead status.

Time conditions.

ACTIONS

Send WhatsApp message.

Send notification.

Create task.

Assign staff.

Update CRM.

Create follow-up.

Add customer tag.

CONTROL

Delay.

If/Else.

Branch.

Wait.

End.

Workflow settings

Workflow name.

Description.

Trigger.

Conditions.

Actions.

Activation status.

Execution history

Tampilkan:

Execution ID.

Workflow.

Trigger event.

Execution time.

Status.

Failed step.

Error message.

Reliability

Workflow engine harus memiliki:

Idempotency.

Retry handling.

Execution logging.

Versioning.

Failure handling.

Tenant isolation.

Jangan mengeksekusi workflow secara langsung di request HTTP yang harus segera selesai. Gunakan background job infrastructure.

---

MODULE 13 — AI OPERATIONS MANAGER

AI Operations Manager adalah asisten khusus untuk clinic owner dan manager.

Berbeda dengan AI Receptionist.

AI Receptionist melayani customer.

AI Operations Manager membantu menjalankan bisnis.

Example questions

How is my clinic performing today?

How many appointments do we have tomorrow?

Which leads need follow-up?

Which branch has the most bookings?

What are the most popular treatments?

Are there unresolved customer conversations?

What operational tasks are overdue?

AI capabilities

Daily business summaries.

Operational summaries.

Data analysis.

Lead insights.

Appointment insights.

Revenue insights.

Workflow recommendations.

Task creation with approval.

Important rules

AI harus mengambil data aktual melalui authorized backend tools.

AI tidak boleh mengarang angka.

AI tidak boleh mengakses data di luar permission user.

Aksi yang berdampak pada customer, keuangan, atau jadwal harus memerlukan otorisasi yang sesuai.

---

MODULE 14 — SUPER ADMIN

Ini dashboard khusus pemilik SaaS.

Platform overview

Total organizations.

Active subscriptions.

Trial organizations.

Monthly recurring revenue.

Subscription churn.

AI usage.

Messaging usage.

Platform health.

Organization management

View organizations.

Create organization.

Suspend organization.

Manage subscription.

View organization status.

View usage.

Subscription management

Contoh paket:

Starter

Basic CRM.

Appointment management.

Limited staff accounts.

Basic dashboard.

Growth

Advanced CRM.

AI Receptionist.

Marketing automation.

Workflow automation.

Advanced analytics.

Enterprise

Multi-branch management.

Advanced automation.

Advanced AI capabilities.

Custom permissions.

Priority support.

Batas penggunaan setiap paket harus dapat dikonfigurasi melalui Super Admin, bukan hardcoded.

Usage management

Monitor:

AI tokens/usage.

WhatsApp messages.

Instagram messages.

Storage.

Active users.

Workflow executions.

Platform security

Platform admin roles.

Audit logs.

Secure access.

Organization isolation.

Sensitive action logging.

---

5. CROSS-MODULE INTEGRATION

Ini bagian yang sangat penting.

Semua modul harus saling terhubung.

Contoh integrasi:

Event	Sistem yang terpengaruh

New WhatsApp inquiry	Inbox, CRM, Leads
New appointment	Calendar, CRM, Notifications
Appointment completed	CRM, Transactions, Follow-up
Payment received	Finance, Dashboard
New customer	CRM, Analytics
Low inventory	Inventory, Tasks, Notifications
New lead	Sales Pipeline, CRM
Workflow triggered	Automation, Notifications
New branch	Organization, Permissions, Settings

Claude harus membangun event-driven architecture yang sesuai kebutuhan, tanpa membuat sistem menjadi terlalu kompleks sejak awal.

---

6. GLOBAL USER EXPERIENCE

General layout

Desktop-first responsive dashboard.

Struktur:

Collapsible sidebar.

Top navigation.

Organization/branch switcher.

Global search.

Notification center.

User profile menu.

Main content area.

Global search

Cari:

Customers.

Leads.

Appointments.

Treatments.

Transactions.

Staff.

Hasil pencarian harus tetap mengikuti permission dan tenant scope.

Notifications

Jenis notifikasi:

New booking.

Appointment reminder.

Cancellation.

New customer.

New lead.

Unanswered conversation.

Low inventory.

Payment received.

Pending approval.

Workflow failure.

UI requirements

Setiap modul harus memiliki:

Loading state.

Empty state.

Error state.

Success feedback.

Form validation.

Search.

Filtering.

Sorting.

Pagination bila diperlukan.

---

7. DATABASE & SECURITY SPECIFICATION

Gunakan PostgreSQL dengan struktur relational yang benar.

Database principles

UUID primary keys.

Foreign keys.

Proper indexes.

Unique constraints.

Timestamps.
