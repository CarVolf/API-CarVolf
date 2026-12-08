# CarVolf BOS: Product Requirements Document

| | |
| --- | --- |
| Document | 02 · Product Requirements |
| Product | CarVolf BOS (Business Operating System), built and deployed as **CarVolf Garage** |
| Version | 1.0 (draft for review) |
| Date | 23 Nov 2026 |
| Companion | [01 · Business Overview](01-business-overview.md). This document turns its business requirements into product requirements; section numbers in brackets point back to it |
| Source of truth | The application in this repository (routes in `src/app`, modules in `src/config/modules.ts`, rules in `src/features/*`), `docs/plan/roadmap.md`, `docs/plan/screens.md`, `docs/architecture/data-model.md`, `docs/design/design-system.md`, `docs/operations/runbook.md` |

### Conventions

**Phase** says when a requirement belongs. **Status** says whether the product meets it today. The labels match the Business Overview.

| Phase | Meaning |
| --- | --- |
| MVP | Release 1: "a garage can run a complete vehicle visit end to end". Built |
| Post-MVP | Release 2 ("Grow") on the roadmap, or a carried-forward item from Release 1 |
| Future | Release 3 ("Differentiate") on the roadmap, or an Opportunity not on the roadmap |

| Status | Meaning |
| --- | --- |
| Available | Built and running in production today |
| Partial | Some of the requirement is built; the gap is stated |
| Planned | On the roadmap, not built |
| Proposed | Not on the roadmap; suggested by this document. Needs a decision |

**Priority** uses MoSCoW for the release the requirement sits in: Must, Should, Could, Won't (this release).

Items needing a decision are marked **[Confirm]** and collected in section 20.

---

## 1. Product overview

CarVolf BOS is a web application for car service garages in India. A garage uses it to run every vehicle visit, from the moment the car arrives to the gate pass that lets it leave, and the records, stock, billing and staff around those visits. CarVolf uses a separate console in the same product to onboard garages, sell plans and maintain shared master data.

| Surface | Who | Route | Status |
| --- | --- | --- | --- |
| Garage app | Garage staff, by role | `/overview`, `/job-sheets`, `/invoices`, … | Available |
| Platform console | CarVolf Super Admins and Admins | `/admin/*` | Available |
| Public vehicle page | Anyone with the vehicle's QR | `/v/[token]` | Available |
| Printed documents | Car owners, suppliers, the gate | Print views of job card, estimate, inspection, invoice, receipt, PO, gate pass, RWR report, QR sticker | Available |

The product is a single responsive web application (desktop, tablet and phone). It has no native mobile app and no offline mode.

## 2. Product vision

Consistent with the Business Overview (section 3, draft, **[Confirm]**):

> Every independent garage in India runs on the same quality of systems as a franchised dealer workshop.

The product expression of that vision: **one Job ID follows each vehicle through the workshop, and the system, not memory or paper, decides what happens next and what is allowed.** A vehicle cannot be billed for work that was not approved, cannot leave unpaid without an explicit decision, and cannot leave without a verified gate pass.

## 3. Product objectives

Each objective supports a business objective (BO) in the Business Overview.

| # | Product objective | Supports | Measured by (section 19) |
| --- | --- | --- | --- |
| PO-1 | Run the full visit in the product with no paper step | BO-1 | Share of deliveries with a gate pass issued in CarVolf |
| PO-2 | Make the first useful day short: a new garage creates its first job card within one day of onboarding | BO-1, BO-5 | Onboarding time |
| PO-3 | Make the paid plans worth upgrading to: inventory, QC and multi-branch sit behind them | BO-2, BO-4 | Free-to-paid conversion |
| PO-4 | Keep money and stock correct by construction | BO-6 | Billing and stock discrepancies |
| PO-5 | Give the owner the day's state on one screen | BO-1, BO-3 | Dashboard use by Garage Admins |
| PO-6 | Let CarVolf operate many garages with a small team | BO-5 | Garages per CarVolf staff member |

## 4. Target users

| User group | Where they work | Device (typical) | Main screens |
| --- | --- | --- | --- |
| Garage owner / Garage Admin | Office or counter | Desktop, phone | Overview, Invoices, Payments, Staff, Settings |
| Garage Manager | Floor and counter | Desktop, tablet | Job Cards, Estimates, Overview |
| Service Advisor | Service counter | Desktop | Check-In, Estimates, Job Cards, Customers |
| Technician | Workshop bay | Tablet, phone | Job Cards assigned to them |
| QC Inspector | Workshop bay | Tablet | Quality Control |
| Receptionist | Front desk | Desktop | Customers, Vehicles, Check-In |
| Store Keeper | Parts store | Desktop | Inventory, Part In, Purchase Orders, Suppliers |
| Accountant | Office | Desktop | Invoices, Payments, Outstandings |
| Gate staff | Gate | Phone | Gate View (verify gate pass) |
| Car owner | Anywhere | Phone | Public vehicle page; printed invoice and gate pass |
| CarVolf Super Admin / Admin | CarVolf | Desktop | Platform console |

**[Confirm]** Device assumptions are drawn from the product's responsive design (tablet sizes for job sheet, QC and gate screens), not from user research.

## 5. User personas

Personas are illustrative and built from the role templates and screen design. They are assumptions until pilot research confirms them (Business Overview A-1 to A-9).

| Persona | Goals | Frustrations today | What CarVolf gives them |
| --- | --- | --- | --- |
| **The owner** (Garage Admin, single location, 8–12 staff) | Know what is in the workshop, what was billed, what is owed; stop leakage | Learns about problems at the end of the day; cash and parts unaccounted for | Overview dashboard; outstanding ageing; gate pass control; stock ledger; activity log |
| **The service advisor** | Check cars in fast, get estimates approved, keep customers informed | Re-writing the same details on paper; disputes over what was approved | Check-in with customer and vehicle lookup; versioned estimates with approval; one Job ID |
| **The technician** | Know what to work on and have the parts ready | Waiting for parts; unclear instructions | Assigned job cards; parts reserved from stock; status updates |
| **The store keeper** | Never run out of fast-moving parts; account for every part | Parts taken without record; stock counts that never match | Reservations against job cards; reorder alerts; purchase orders; Part In log |
| **The accountant** | Correct GST invoices and a clear list of who owes what | Hand-made invoices; chasing payments without a list | Invoices drafted from job cards; GST engine; receipts; Outstandings by age |
| **The multi-branch owner** (Business plan) | Compare and control several branches | No combined view; staff move between branches | Branch switcher; branch-scoped staff and stock. Consolidated view is Post-MVP |
| **The CarVolf operator** | Onboard garages quickly and keep master data clean | Manual setup per garage | Provisioning wizard; approvals queue; shared masters; per-garage features |

## 6. User journeys

### 6.1 Core journey: one vehicle visit (MVP, Available)

```
Arrival ─► Check-In ─► Inspection* ─► Estimate ─► Customer decision
                                            │            │
                                            │      approved ─► Job Card ─► QC* ─► Invoice ─► Payment / Pay Later ─► Delivery checklist ─► Gate pass ─► Gate verifies ─► Delivered
                                            │
                                      rejected / walks away ─► RWR ─► follow-up ─► hand back
* optional per garage (Settings → Workflow)
```

| Step | Actor | What happens in the product | Requirement |
| --- | --- | --- | --- |
| 1 | Advisor | Finds or adds the customer and vehicle, records odometer (pre-filled from the last visit) and complaint; the visit gets a Job ID | PR-031, PR-041 |
| 2 | Technician / Advisor | Records the inspection checklist; findings carry to the job card | PR-051 |
| 3 | Advisor | Prepares the estimate; sends it; records approval or rejection; revisions create versions | PR-061 – PR-065 |
| 4 | System | Approval opens the job card with the approved lines | PR-064 |
| 5 | Technician | Works the job card; parts are reserved and issued from stock; shortages can raise a PO | PR-042, PR-044, PR-111 |
| 6 | QC Inspector | Passes or fails; a fail goes back for rework | PR-046 |
| 7 | System / Accountant | Pass drafts the invoice from the job card; accountant issues it | PR-071 |
| 8 | Accountant | Records payment (full, partial) or allows Pay Later | PR-074, PR-075 |
| 9 | Service desk | Runs the delivery checklist; issues the gate pass with a one-time code shown once | PR-047 |
| 10 | Gate staff | Scans the QR or enters pass number and code; releases only on a match | PR-048 |
| 11 | System | Visit moves to Completed Jobs with billed and due amounts | PR-049 |

### 6.2 Supporting journeys

| Journey | Actor | Status |
| --- | --- | --- |
| Counter sale (parts or services without a job card) | Accountant | Available |
| Receive a purchase order, fully or in parts | Store Keeper | Available |
| Record parts received without a PO (Part In) | Store Keeper | Available |
| Collect an overdue payment from the Outstandings list | Accountant | Available |
| Follow up a return without repair and hand the vehicle back | Advisor | Available |
| Add a staff member, give login access, set role and per-person permissions | Garage Admin | Available |
| Onboard a new garage (garage, branch, roles, owner login, plan) | CarVolf Super Admin | Available |
| Approve a garage's request to change its name or GSTIN | CarVolf Admin | Available |
| Book an appointment; schedule pick-up and drop | Receptionist | Planned (Post-MVP) |
| Send a service reminder over WhatsApp | System | Planned (Post-MVP) |

## 7. Product modules

Evaluated against the application and roadmap. "Module" here is the product area; the module key is the one in `src/config/modules.ts` where one exists.

| # | Module | Route(s) | Module key | Phase | Status |
| --- | --- | --- | --- | --- | --- |
| M1 | Dashboard | `/overview` | `dashboard` | MVP | Available |
| M2 | Garage and branch management | `/garage`, `/branches` | `garage_profile`, `branches` | MVP | Available. Multi-branch reporting and transfers Post-MVP |
| M3 | Customer management | `/vehicles` (combined), `/customers/[id]` | `customers` | MVP | Available. Engagement features Post-MVP |
| M4 | Vehicle management | `/vehicles`, `/vehicles/[id]` | `vehicles` | MVP | Available |
| M5 | Service orders (Check-In, Job Cards, QC, Delivery, RWR, Completed Jobs) | `/check-in`, `/job-sheets`, `/qc`, `/delivery`, `/rwr`, `/completed` | `check_in`, `job_sheets`, `qc`, `delivery`, `rwr`, `completed` | MVP | Available |
| M6 | Vehicle inspection | `/inspections` | `inspections` | MVP | Available. Per-garage checklists Post-MVP |
| M7 | Estimates and approvals | `/estimates` | `estimates` | MVP | Available |
| M8 | Invoices and payments | `/invoices`, `/payments`, `/payments/outstanding`, `/job-sheets/payments` | `invoices`, `payments` | MVP | Available. Refunds, credit notes, gateway Post-MVP |
| M9 | Staff management | `/staff`, `/settings/roles` | `staff` | MVP | Available. Attendance and leave Post-MVP |
| M10 | Inventory and spare parts | `/inventory/parts`, `/inventory/part-in` | `inventory` | MVP | Available |
| M11 | Suppliers | `/inventory/suppliers` | `inventory` | MVP | Available |
| M12 | Purchase orders | `/inventory/purchase-orders` | `inventory` | MVP | Available |
| M13 | Expenses | none | none | Post-MVP (proposed) | **Proposed. Not built, not on the roadmap** |
| M14 | Reports and analytics | `/reports` (planned) | `reports` | Post-MVP | Partial: dashboard, list exports and stat cards Available; Reports module Planned |
| M15 | Notifications | Header bell; `/notifications` (planned) | `notifications` | MVP / Post-MVP | Partial: in-app notifications Available; notifications page and outbound channels Planned |
| M16 | Settings | `/settings` | `settings` | MVP | Available |
| M17 | Subscription (garage side) | `/subscription` | `subscription` | MVP | Available. Online payment Post-MVP |
| M18 | Platform console | `/admin/*` | console areas | MVP | Available |
| M19 | Appointments, Pick & Drop, Leads, Campaigns, Feedback, Membership, Documents | planned routes | release 2 keys | Post-MVP | Planned |
| M20 | Workshop Monitor, AI & Automation | planned routes | release 3 keys | Future | Planned |

## 8. Feature descriptions

### M1 · Dashboard
Headline numbers for a chosen period and branch (revenue, active jobs, vehicles in workshop, pending payments), a six-month revenue trend, workshop status by stage, the pending-payments queue, recent activity, quick actions, and an Engineer Performance view. Period and branch filters; CSV export. Live business alerts (low stock, payments overdue 30+ days, jobs awaiting parts, plan limits) appear in the header bell.

### M2 · Garage and branch management
**Garage Profile:** name (change goes to CarVolf approval), contact details, tagline, description, established year, services offered, hours, social links, garage icon and cover image. **Branches:** add branches up to the plan's limit; each branch has its own address, GSTIN, UPI ID, bays (with type and order), hours and facilities. Staff can be limited to branches; the active branch is chosen from a switcher.

### M3 · Customer management
Individual and business customers (GSTIN for business), mobile, email, address, preferred channel. One list combines customers with the vehicles they own, with expandable rows. Customer page: overview, vehicles, service history, invoices; activity. Duplicate checks on mobile number.

### M4 · Vehicle management
Vehicle records against the shared vehicle master (make, model, variant), registration number with Indian format checks, fuel, transmission, colour, VIN, engine number, odometer, insurance, PUC, RC and warranty dates, next service due. Ownership change. QR sticker (print) opening a public service-history page. Vehicle page: overview, service history, reminders, documents and photos (placeholder), notes.

### M5 · Service orders
**Check-In** (optional step): arrival, complaint, odometer, decision to inspect, estimate or return. **Job Cards:** services, parts and labour; engineer and bay; status (Received, In Progress, Awaiting Parts, Paused, Awaiting QC, Completed); stock reservation and issue; PO from shortages; A4 job card print. **Quality Control** (optional step): queue, pass/fail checklist, rework, history. **Ready to Deliver:** vehicles whose bill is paid or allowed Pay Later; handover checklist; gate pass with one-time code and QR; Gate View for verification; 4×6 in gate pass print. **RWR:** return without repair from any open stage, with reason, follow-up and hand-back; printable report. **Completed Jobs:** delivered visits with billed and due amounts, filters by year, technician and payment state.

### M6 · Vehicle inspection
Inspection checklist per visit with item results and issue flags; completing an inspection moves the visit on (to estimate or job card); A4 inspection report.

### M7 · Estimates and approvals
Estimates with service and part lines, GST, validity date; send to customer; record approval or rejection; revise into a new version (current version listed); expired when past validity. Approval creates the job card; rejection can lead to RWR. A4 estimate print.

### M8 · Invoices and payments
Tax invoices (GST: CGST/SGST or IGST by place of supply) and payment memos (non-GST); job invoices drafted when QC passes (or on completion when QC is off); counter sales; void and reissue; UPI QR on the invoice; A4 print. Payments: full, partial, multiple invoices per receipt, Pay Later with due date, receipts with print. Outstandings by age (0–30, 31–60, 61–90, 90+ days) with collect and pay-later actions; CSV.

### M9 · Staff management
Staff directory with roles, branches, login state, driver flag; add, edit, deactivate, delete (soft, keeps history); give login access by one-time set-password link; roles with a six-right matrix per module; per-person View/Edit/Delete overrides; at least one Garage Admin always remains; plan staff limit enforced.

### M10 · Inventory and spare parts
Parts catalogue with part numbers, categories and brands (CarVolf shared plus the garage's own), HSN, GST, prices, units, reorder level, bin location, compatible vehicles; per-branch stock; stock adjustments with reasons; every change in a ledger; Part In log of all stock received and Record Part In for parts bought without a PO.

### M11 · Suppliers
Supplier records with contact, GSTIN, payment terms, default supplier, active flag; supplier detail with its purchase orders.

### M12 · Purchase orders
Draft, place, receive in full or in parts (stock goes in at the receipt cost), cancel; raised manually or from job card shortages; A4 print; filters by status and supplier.

### M13 · Expenses (Proposed)
Not present in the product or the roadmap. A garage's operating expenses (rent, salaries, utilities, consumables bought for cash) are not recorded, so the dashboard shows revenue but not profit. Proposed requirements are in section 9.13. **[Confirm]** whether expenses belong in CarVolf or in the garage's accounting software.

### M14 · Reports and analytics
Today: the dashboard, stat cards on every list, and CSV exports of every main list. Planned: a Reports module with standard reports and GST filing exports.

### M15 · Notifications
Today: in-app notifications for key events (vehicle checked in, estimate sent, sent to QC, vehicle ready, invoice raised, payment received, RWR, low stock) delivered to staff who can see that module and branch, plus live business alerts; per-garage alert switches in Settings → Alerts. Planned: a notifications page and outbound channels (email, WhatsApp, SMS).

### M16 · Settings
Company details; Workflow (switch Check-In, Inspections and QC on or off); Tax (GST rates); Documents (terms, footer line, defaults); Alerts; Numbering (prefix and next number per document series, CarVolf Super Admin only).

### M17 · Subscription
Current plan, usage against limits (branches, staff, vehicles this month), plan comparison and change request. Payment for plans is handled outside the product.

### M18 · Platform console
Garages (list, five-step add wizard, detail with subscription, usage, services and team, support mode to act inside a garage), Pending Approvals, Plans (catalogue, plan access, subscriptions, add-ons), Garage Features, masters (vehicles, services, locations, parts), Admin Users with areas, Branding (brand logo, default garage icon and cover, "Powered by CarVolf" on documents).

## 9. Functional requirements

Columns: **ID**, requirement, **Phase**, **Priority** (MoSCoW within its phase), **Status**.

### 9.1 Dashboard (M1)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-001 | Show revenue, active jobs, vehicles in workshop and pending payments for a chosen period and branch | MVP | Must | Available |
| PR-002 | Show a six-month revenue trend and workshop status by stage | MVP | Should | Available |
| PR-003 | List pending payments and recent activity with links to the records | MVP | Should | Available |
| PR-004 | Show engineer performance (work completed per engineer in the period) | MVP | Could | Available |
| PR-005 | Export the dashboard figures as CSV | MVP | Could | Available |
| PR-006 | Raise business alerts for low stock, payments overdue 30+ days, jobs awaiting parts and plan limits | MVP | Should | Available |
| PR-007 | Compare branches side by side | Post-MVP | Should | Planned |
| PR-008 | Show profit (revenue less expenses and cost of parts) | Post-MVP | Could | Proposed (depends on PR-131) |

### 9.2 Garage and branch management (M2)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-011 | Maintain the garage profile (contacts, description, services, hours, social links) | MVP | Must | Available |
| PR-012 | Send a garage name change to CarVolf for approval before it applies | MVP | Must | Available |
| PR-013 | Upload a garage icon and cover; print the icon on documents | MVP | Should | Available |
| PR-014 | Add branches up to the plan's branch limit, each with address, GSTIN and UPI ID | MVP | Must | Available |
| PR-015 | Maintain bays, hours and facilities per branch | MVP | Should | Available |
| PR-016 | Switch the active branch; scope lists and actions to it | MVP | Must | Available |
| PR-017 | Transfer stock between branches | Post-MVP | Should | Planned |
| PR-018 | Show consolidated figures across branches | Post-MVP | Should | Planned |

### 9.3 Customer management (M3)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-021 | Add and edit individual and business customers, with GSTIN for business | MVP | Must | Available |
| PR-022 | Warn on a duplicate mobile number | MVP | Must | Available |
| PR-023 | Add a customer together with their first vehicle | MVP | Must | Available |
| PR-024 | Show a customer's vehicles, service history and invoices | MVP | Must | Available |
| PR-025 | Search customers by name, mobile or registration | MVP | Must | Available |
| PR-026 | Export customers as CSV | MVP | Could | Available |
| PR-027 | Send service and document reminders (WhatsApp, SMS, email) | Post-MVP | Should | Planned |
| PR-028 | Run campaigns, memberships and coupons; collect feedback | Post-MVP | Could | Planned |
| PR-029 | Capture and convert leads | Post-MVP | Could | Planned |

### 9.4 Vehicle management (M4)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-031 | Add vehicles against the shared make/model/variant master with registration number checks | MVP | Must | Available |
| PR-032 | Record insurance, PUC, RC, warranty and next-service dates | MVP | Should | Available |
| PR-033 | Keep the last odometer reading and pre-fill it at the next check-in | MVP | Should | Available |
| PR-034 | Change a vehicle's owner, keeping its history | MVP | Should | Available |
| PR-035 | Print a QR sticker that opens a public service-history page without personal data or prices | MVP | Should | Available |
| PR-036 | Archive or mark a vehicle inactive | MVP | Could | Available |
| PR-037 | Attach photos and documents to a vehicle | Post-MVP | Should | Planned |

### 9.5 Service orders (M5)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-041 | Create a visit with one Job ID that never resets, from Check-In or directly as a job card | MVP | Must | Available |
| PR-042 | Run a job card with services, parts and labour, engineer, bay and status | MVP | Must | Available |
| PR-043 | Let each garage switch Check-In, Inspections and QC on or off | MVP | Should | Available |
| PR-044 | Reserve parts for a job card and issue them on use; show shortages | MVP | Must | Available |
| PR-045 | Print an A4 job card for the workshop | MVP | Must | Available |
| PR-046 | Pass or fail a vehicle at QC; a fail returns it for rework | MVP | Must | Available |
| PR-047 | Release a vehicle only when its bill is paid or Pay Later is allowed; run a handover checklist; issue a gate pass with a one-time code shown once | MVP | Must | Available |
| PR-048 | Verify a gate pass at the gate by QR or pass number and code; lock after 5 wrong attempts | MVP | Must | Available |
| PR-049 | List completed visits with billed and due amounts; filter by year, technician and payment state | MVP | Should | Available |
| PR-050 | Record a return without repair from any open stage, with reason, follow-up and hand-back; print an RWR report | MVP | Must | Available |

### 9.6 Vehicle inspection (M6)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-051 | Record an inspection checklist per visit with results and issue flags | MVP | Must | Available |
| PR-052 | Carry inspection findings to the estimate and job card | MVP | Must | Available |
| PR-053 | Print an A4 inspection report | MVP | Should | Available |
| PR-054 | Let each garage define its own inspection and QC checklists | Post-MVP | Should | Planned |
| PR-055 | Attach photos to inspection items | Post-MVP | Should | Planned |

### 9.7 Estimates and approvals (M7)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-061 | Create an estimate with service and part lines, GST and a validity date | MVP | Must | Available |
| PR-062 | Mark an estimate sent; show it as Awaiting Approval | MVP | Must | Available |
| PR-063 | Revise an estimate into a new version, keeping earlier versions | MVP | Must | Available |
| PR-064 | Record approval, which opens the job card with the approved lines | MVP | Must | Available |
| PR-065 | Record rejection; show estimates past validity as Expired | MVP | Must | Available |
| PR-066 | Send the estimate to the customer over WhatsApp/SMS with an approval link | Post-MVP | Should | Planned (depends on PR-151) |

### 9.8 Invoices and payments (M8)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-071 | Draft the job invoice from the job card when QC passes (or on completion without QC) | MVP | Must | Available |
| PR-072 | Compute GST per line: CGST + SGST within the state, IGST across states, using HSN/SAC and rate | MVP | Must | Available |
| PR-073 | Issue payment memos for non-GST collections; sell without a job card (counter sale) | MVP | Must | Available |
| PR-074 | Record full and partial payments, across several invoices, with a numbered receipt | MVP | Must | Available |
| PR-075 | Allow Pay Later with a due date | MVP | Must | Available |
| PR-076 | Show a UPI QR for the branch's UPI ID on the invoice | MVP | Should | Available |
| PR-077 | Void an issued invoice and reissue; never edit or delete an issued invoice | MVP | Must | Available |
| PR-078 | List outstanding dues by age with collect and pay-later actions; export CSV | MVP | Must | Available |
| PR-079 | Issue document numbers with a prefix and running number, gap-free, per series | MVP | Must | Available |
| PR-080 | Refunds and credit notes | Post-MVP | Should | Planned |
| PR-081 | Collect customer payments online through a payment gateway | Future | Could | Proposed |
| PR-082 | Export GST filing data (GSTR-1 ready) | Post-MVP | Should | Available |

### 9.9 Staff management (M9)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-091 | Add staff with or without a login; enforce the plan's staff limit | MVP | Must | Available |
| PR-092 | Give login access through a one-time set-password link | MVP | Must | Available |
| PR-093 | Edit roles with six rights per module (view, create, edit, delete, export, settings) | MVP | Must | Available |
| PR-094 | Override View/Edit/Delete per module for one person | MVP | Should | Available |
| PR-095 | Edit, deactivate and delete staff (delete keeps their name on past records); keep at least one Garage Admin | MVP | Must | Available |
| PR-096 | Limit staff to branches | MVP | Should | Available |
| PR-097 | Record attendance and leave | Post-MVP | Could | Planned |
| PR-098 | Sign in with phone OTP | Post-MVP | Could | Planned |

### 9.10 Inventory and spare parts (M10)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-101 | Keep a parts catalogue with part number, category, brand, HSN, GST, prices, unit, reorder level and compatible vehicles | MVP | Must | Available |
| PR-102 | Keep stock per branch; change it only through a ledger (receipt, issue, adjustment with reason) | MVP | Must | Available |
| PR-103 | Alert when available stock reaches the reorder level | MVP | Should | Available |
| PR-104 | Show every part received at the branch with source, cost and who (Part In) | MVP | Should | Available |
| PR-105 | Record parts received without a PO, with optional supplier and bill number | MVP | Should | Available |
| PR-106 | Import the parts catalogue from a file | Post-MVP | Should | Planned |
| PR-107 | Add part images | Post-MVP | Could | Planned |

### 9.11 Suppliers (M11)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-108 | Keep supplier records with contact, GSTIN, payment terms and a default supplier | MVP | Must | Available |
| PR-109 | Show a supplier's purchase orders | MVP | Should | Available |
| PR-110 | Show amounts owed to each supplier (payables) | Post-MVP | Could | Proposed |

### 9.12 Purchase orders (M12)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-111 | Create purchase orders manually or from job card shortages | MVP | Must | Available |
| PR-112 | Place, receive in full or in parts, and cancel a purchase order | MVP | Must | Available |
| PR-113 | Receiving adds stock at the receipt cost and links the movement to the PO | MVP | Must | Available |
| PR-114 | Print an A4 purchase order | MVP | Should | Available |
| PR-115 | Attach the supplier's bill to a PO | Post-MVP | Could | Planned |

### 9.13 Expenses (M13, Proposed)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-131 | Record an expense with date, category, amount, payment method, branch and note | Post-MVP | Could | Proposed **[Confirm]** |
| PR-132 | Maintain expense categories per garage | Post-MVP | Could | Proposed |
| PR-133 | List and export expenses by period and category | Post-MVP | Could | Proposed |
| PR-134 | Attach a bill photo to an expense | Post-MVP | Won't (until file storage for documents) | Proposed |

### 9.14 Reports and analytics (M14)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-141 | Export each main list as CSV with the filters applied | MVP | Must | Available |
| PR-142 | Show stat cards on list pages for the current period | MVP | Should | Available |
| PR-143 | Provide standard reports: sales, collections, GST summary, stock valuation, job turnaround | Post-MVP | Should | Planned |
| PR-144 | Keep a document library of issued documents | Post-MVP | Could | Planned |
| PR-145 | Show an activity log viewer per garage | Post-MVP | Should | Planned |

### 9.15 Notifications (M15)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-146 | Notify staff in the app of key events, only those who can see the module and branch | MVP | Should | Available |
| PR-147 | Let each garage switch alert types on or off | MVP | Could | Available |
| PR-148 | Show unread notifications in the header bell | MVP | Should | Available |
| PR-149 | Provide a notifications page with history | Post-MVP | Could | Planned |
| PR-151 | Send notifications and reminders by email, WhatsApp and SMS | Post-MVP | Must | Planned |

### 9.16 Settings (M16)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-161 | Maintain company details (legal name, PAN, GSTIN via approval) | MVP | Must | Available |
| PR-162 | Switch workflow steps (Check-In, Inspections, QC) | MVP | Should | Available |
| PR-163 | Maintain GST rates | MVP | Must | Available |
| PR-164 | Set document terms and footer | MVP | Should | Available |
| PR-165 | Set document numbering prefixes and next numbers (CarVolf Super Admin only) | MVP | Should | Available |

### 9.17 Subscription and platform (M17, M18)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-171 | Show a garage its plan, usage against limits and plan comparison; accept a change request | MVP | Must | Available |
| PR-172 | Onboard a garage in one guided flow (garage, branch, roles, owner login, plan) | MVP | Must | Available |
| PR-173 | Approve or reject garage change requests | MVP | Must | Available |
| PR-174 | Manage plans, plan access, subscriptions and add-ons | MVP | Must | Available |
| PR-175 | Switch modules per garage | MVP | Should | Available |
| PR-176 | Maintain shared masters (vehicles, services, locations, parts) | MVP | Must | Available |
| PR-177 | Manage admin users with area-based access | MVP | Should | Available |
| PR-178 | Set brand assets and the "Powered by CarVolf" seal | MVP | Could | Available |
| PR-179 | Enforce the monthly vehicle limit at check-in (warn, then block at 110%) | Post-MVP | Should | Partial: usage is counted and shown; not enforced at check-in |
| PR-180 | Collect plan payments online | Post-MVP | Must | Planned |
| PR-181 | Send welcome and invite messages automatically | Post-MVP | Should | Planned (depends on PR-151) |

### 9.18 Post-MVP operational modules (M19) and Future (M20)

| ID | Requirement | Phase | Priority | Status |
| --- | --- | --- | --- | --- |
| PR-191 | Book appointments and convert them to check-ins | Post-MVP | Should | Planned |
| PR-192 | Schedule pick-up and drop with a driver | Post-MVP | Could | Planned |
| PR-193 | Show a workshop board of bays (TV view) | Future | Could | Planned |
| PR-194 | Suggest estimates and predict maintenance (AI) | Future | Could | Planned |
| PR-195 | Let car owners book through a CarVolf listing | Future | Could | Planned |
| PR-196 | Integrate fleet, insurance and connected-car data (Enterprise) | Future | Could | Planned |
| PR-197 | White-label the product for large customers | Future | Could | Planned |
| PR-198 | Native mobile app for technicians and owners | Future | Could | Proposed |

## 10. Non-functional requirements

| ID | Area | Requirement | Status |
| --- | --- | --- | --- |
| PR-201 | Security · tenancy | Every operational record carries the garage; every query filters by it; cross-garage access is tested | Available |
| PR-202 | Security · access | Every page, server action and route handler checks the user's module rights on the server; the browser is never trusted | Available |
| PR-203 | Security · secrets | Passwords hashed (Better Auth); gate pass codes stored only as a keyed hash; one-time links expire and are single-use | Available |
| PR-204 | Security · abuse | Rate limits on public and sensitive endpoints (set-password 10 per 15 min per IP, public vehicle page 60 per min per IP, gate verification 30 per 10 min per user, exports 20 per 10 min per user) | Available |
| PR-205 | Security · headers | Content Security Policy, frame denial, no-sniff, strict referrer policy, HSTS in production | Available |
| PR-206 | Auditability | Changes to records write an activity entry in the same transaction (who, what, before, after) | Available |
| PR-207 | Correctness · money | Money stored in paise; GST maths in one module; amounts in words in Indian format | Available |
| PR-208 | Correctness · numbering | Document numbers allocated inside the business transaction: no gaps, no reuse | Available |
| PR-209 | Correctness · stock | Stock changes only through the stock service with row locks; on-hand never below reserved or zero | Available |
| PR-210 | Performance | The ten heaviest queries measured and indexed against a 3-million-row data set; list pages paginate on the server | Available |
| PR-211 | Availability · recovery | Point-in-time restore of at least 7 days; documented restore drill and rollback | Available (runbook). **[Confirm]** retention on the production database plan |
| PR-212 | Observability | Health endpoint reporting version and database; error tracking ready (Sentry, off until configured) | Partial: Sentry not configured in production |
| PR-213 | Accessibility | Keyboard reachable, visible focus, labelled controls; automated accessibility checks in end-to-end tests | Available |
| PR-214 | Responsiveness | Works at 375, 768 and 1280 px; tablet sizes for job sheet, QC and gate | Available |
| PR-215 | Design consistency | One design system (CarVolf identity on Ghost-UI); page layout of top bar, primary tabs bar, stat cards, filter row and table; enforced by guardrail tests | Available |
| PR-216 | Localisation | Indian formats (₹, dates, mobile, registration), Asia/Kolkata time, English UI | Available. Regional languages are Proposed |
| PR-217 | Data residency | Production data in an India region | **Not met**: production database is in Singapore (`aws-ap-southeast-1`) since 8 Dec 2026 **[Confirm]** move to India |
| PR-218 | Privacy | Data handling per the runbook's DPDP Act notes (retention, deletion on request) | Partial: documented; tooling for export and deletion requests Proposed |
| PR-219 | Browser support | Current Chrome, Edge, Safari and Firefox | Assumed. **[Confirm]** minimum versions |

## 11. MVP scope

The MVP is Release 1 and is built (Business Overview section 14).

| In MVP | Modules |
| --- | --- |
| Visit flow | M5 Service orders, M6 Inspection, M7 Estimates |
| Records | M3 Customers, M4 Vehicles, M2 Garage and branches |
| Money | M8 Invoices and payments |
| Stock | M10 Inventory, M11 Suppliers, M12 Purchase orders |
| People | M9 Staff |
| Visibility | M1 Dashboard, in-app part of M15 Notifications, CSV part of M14 |
| Control | M16 Settings, M17 Subscription, M18 Platform console |

MVP requirements: every requirement in section 9 with Phase "MVP" (PR-001 – PR-006, PR-011 – PR-016, PR-021 – PR-026, PR-031 – PR-036, PR-041 – PR-050, PR-051 – PR-053, PR-061 – PR-065, PR-071 – PR-079, PR-091 – PR-096, PR-101 – PR-105, PR-108 – PR-109, PR-111 – PR-114, PR-141 – PR-142, PR-146 – PR-148, PR-161 – PR-165, PR-171 – PR-178) and the non-functional requirements PR-201 – PR-216.

## 12. Post-MVP scope (Release 2)

| Theme | Requirements |
| --- | --- |
| Messaging and reminders | PR-027, PR-066, PR-151, PR-181 |
| Bookings | PR-191, PR-192 |
| Customer engagement | PR-028, PR-029 |
| Multi-branch | PR-007, PR-017, PR-018 |
| Finance | PR-080, PR-082, PR-110 (proposed), PR-131 – PR-134 (proposed) |
| Reports | PR-143 – PR-145, PR-149 |
| Files | PR-037, PR-055, PR-107, PR-115 |
| Configuration | PR-054, PR-106 |
| People | PR-097, PR-098 |
| Platform | PR-179, PR-180 |
| Non-functional | PR-212 (Sentry live), PR-217 (India region), PR-218 (privacy tooling) |

## 13. Future product capabilities (Release 3 and beyond)

| Capability | Requirement | Source |
| --- | --- | --- |
| Workshop Monitor (bay board, TV view) | PR-193 | Roadmap Release 3 |
| AI: smart estimates, predictive maintenance, parts and scheduling suggestions | PR-194 | Roadmap Release 3 |
| Car owner self-booking through a CarVolf listing | PR-195 | Roadmap Release 3 |
| Fleet, insurance and connected-car integrations | PR-196 | Roadmap Release 3 |
| White label | PR-197 | Roadmap Release 3 |
| Online customer payments | PR-081 | Opportunity (Business Overview 10.2) |
| Native mobile app | PR-198 | Opportunity |
| Online parts storefront | none yet | Opportunity (Business Overview 10.2) |
| Regional language UI | none yet | Proposed |

## 14. Feature prioritisation (MoSCoW)

### 14.1 MVP (Release 1, built)

| Must | Should | Could | Won't (in MVP) |
| --- | --- | --- | --- |
| One Job ID visit flow; job cards; estimates with approval; QC; payment gate and gate pass; RWR | Workflow switches; dashboard trend and alerts; branch bays and hours; per-person permissions; Part In | Engineer performance; dashboard CSV; vehicle archive; alert switches; brand seal | Messaging; appointments; pick & drop; reports module; refunds and credit notes; file attachments; online payments; expenses |
| GST invoices, payment memos, counter sale, void and reissue | QR sticker and public page; odometer pre-fill; owner change | | |
| Payments, Pay Later, Outstandings | Reorder alerts; supplier POs list | | |
| Customers, vehicles, staff, roles, branches | In-app notifications | | |
| Parts, stock ledger, reservations, suppliers, POs | Numbering settings | | |
| Garage onboarding, plans, approvals, masters | | | |

### 14.2 Post-MVP (Release 2)

| Must | Should | Could | Won't (in Release 2) |
| --- | --- | --- | --- |
| Outbound messaging (PR-151) | Reminders (PR-027); estimate approval link (PR-066); appointments (PR-191) | Pick & drop (PR-192); campaigns, memberships, coupons, feedback (PR-028); leads (PR-029) | AI features; white label; integrations |
| Plan payments online (PR-180) | Refunds and credit notes (PR-080); GST exports (PR-082); standard reports (PR-143) | Expenses (PR-131 – PR-133) **[Confirm]**; supplier payables (PR-110) | Native mobile app |
| | Branch comparison and stock transfer (PR-007, PR-017, PR-018); activity log viewer (PR-145) | Attendance and leave (PR-097); phone OTP sign-in (PR-098); notifications page (PR-149) | |
| | Vehicle limit enforcement (PR-179); file attachments (PR-037, PR-055); per-garage checklists (PR-054); catalogue import (PR-106) | Part images (PR-107); PO bill attachment (PR-115); document library (PR-144) | |

**[Confirm]** The Release 2 order. The Business Overview (section 7) asks pilot interviews to rank pain points; that ranking should set the order within each column.

## 15. Feature dependencies

| Feature | Depends on | Why |
| --- | --- | --- |
| Reminders, campaigns, estimate approval link, automatic invites (PR-027, PR-028, PR-066, PR-181) | Messaging provider (PR-151) | No outbound channel exists today |
| Plan payments online (PR-180) | Payment gateway account and integration | Plan changes are requests today |
| Online customer payments (PR-081) | Payment gateway; reconciliation with receipts (PR-074) | Payments are recorded, not processed |
| Photos and attachments (PR-037, PR-055, PR-107, PR-115, PR-134) | Document file storage (private, not public images) | Image storage exists for brand and garage icons only |
| Profit on the dashboard (PR-008) | Expenses (PR-131) and part cost on job cards | Revenue alone is shown today |
| Supplier payables (PR-110) | Supplier bills recorded against POs and Part In | Receipts record cost but not the bill as a payable |
| Inter-branch stock transfer (PR-017) | Stock service transfer reasons (exist in the ledger: transfer in/out) | Ledger supports it; screens do not |
| Consolidated branch views (PR-018) | Branch on activity log; reports (PR-143) | Today views are per active branch |
| GST exports (PR-082) | Invoice data with place of supply and HSN/SAC (exists) | Data is ready; export format is not built |
| Appointments to check-in (PR-191) | Check-In (PR-041) | Check-In is the conversion target |
| Pick & drop (PR-192) | Appointments (PR-191); driver flag on staff (exists) | |
| Customer self-booking (PR-195) | Appointments (PR-191); public garage listing | |
| AI estimates (PR-194) | History of estimates and job cards per vehicle model (exists) | |
| Vehicle limit enforcement (PR-179) | Usage counting (exists) | Only the block at check-in is missing |

## 16. Acceptance criteria

Acceptance criteria for MVP requirements are the conditions the built product must keep meeting; they are the regression baseline. Post-MVP criteria are the definition of done for the planned work.

### 16.1 MVP (regression baseline)

| Req | Given / when / then |
| --- | --- |
| PR-041 | Given a vehicle arrives, when the advisor checks it in, then a Job ID is issued, unique in the garage, and every later document for the visit shows it |
| PR-044 | Given a job card line for a part with 3 available, when 5 are added, then 3 are reserved, the line shows 2 short, and a purchase order can be raised for 2 |
| PR-046 | Given a vehicle at QC, when the inspector fails it, then the job card returns to work and no invoice is drafted; when it passes, the invoice is drafted |
| PR-047 | Given an unpaid invoice without Pay Later, when the desk tries to issue a gate pass, then it is refused; after payment or Pay Later, the gate pass is issued and its code shown once |
| PR-048 | Given a gate pass, when the gate enters a wrong code 5 times, then the pass is locked; with the right code, the vehicle is marked delivered |
| PR-050 | Given an open visit at any stage, when it is marked RWR with a reason, then it leaves the active lists, appears in RWR Awaiting Handover, and can be handed back |
| PR-063 / PR-064 | Given an estimate in version 2, when version 2 is approved, then a job card opens with version 2's lines and version 1 stays read-only |
| PR-072 | Given a branch in Rajasthan and a customer place of supply in Rajasthan, then GST splits into CGST and SGST; with place of supply in Maharashtra, it is IGST; totals match a hand calculation to the paisa |
| PR-077 | Given an issued invoice, then it cannot be edited or deleted; voiding it keeps the number and allows a new invoice |
| PR-079 | Given two invoices saved at the same moment, then they get consecutive numbers with no gap and no duplicate |
| PR-091 | Given a garage at its plan's staff limit, when the admin adds an active staff member, then it is refused with the limit stated |
| PR-094 | Given a technician with an override removing Delete on Customers, then the delete control is hidden and the server refuses the action |
| PR-095 | Given the only Garage Admin, when someone tries to delete or deactivate them, then it is refused |
| PR-102 | Given any sequence of receipts, issues and adjustments, then on-hand equals the sum of the ledger and never falls below reserved or zero |
| PR-105 | Given a part received without a PO, when it is recorded with supplier and bill number, then stock rises, a Part In row shows the supplier and "Bill <no.>", and the activity log records it |
| PR-112 / PR-113 | Given a PO for 10, when 6 are received, then stock rises by 6 at the receipt cost and the PO stays open for 4 |
| PR-146 | Given an invoice raised at branch A, then only staff who can view Invoices and branch A are notified |
| PR-201 | Given a user of garage A, when they request any record of garage B by ID, then nothing is returned |

### 16.2 Post-MVP (definition of done, draft)

| Req | Given / when / then |
| --- | --- |
| PR-151 | Given a messaging provider is configured, when a reminder is due, then the customer receives it on their preferred channel and the send is logged with its delivery status |
| PR-066 | Given a sent estimate, when the customer opens the approval link and approves, then the estimate is approved with the customer recorded as the approver and the job card opens |
| PR-080 | Given a paid invoice, when a credit note is issued for part of it, then the outstanding and GST figures reduce by the credit, with its own gap-free number |
| PR-131 | Given an expense recorded for branch A in November, then it appears in November's expense list and, once PR-008 exists, reduces that month's profit |
| PR-179 | Given a garage at 100% of its monthly vehicle limit, when a vehicle is checked in, then a warning shows; at 110%, check-in is refused with the plan named |
| PR-180 | Given a garage chooses a paid plan, when payment succeeds, then the subscription activates without CarVolf staff action and an invoice is issued to the garage |
| PR-191 | Given an appointment for today, when the customer arrives, then the receptionist converts it to a check-in with the customer and vehicle already filled |

## 17. Product constraints

| Constraint | Detail | Source |
| --- | --- | --- |
| Market | India only: GST, UPI, Indian formats, Asia/Kolkata | Product design |
| Vehicle type | Cars (vehicle master and service catalogue) | Masters |
| Platform | Web only; no native app; needs a connection (no offline mode) | Architecture |
| Payments | Recorded, not processed; UPI QR uses the branch's own UPI ID | Roadmap N7 |
| Messaging | None sent today; gate pass code shown to staff, not sent by SMS (by design) | Roadmap, Phase 8 decision |
| Files | Images for brand and garage icons and covers only | Branding work |
| Single sign-in method | Email and password; phone OTP planned | Roadmap N3 |
| Language | English UI | Product |
| Tenancy | Application-level scoping with guardrail tests (not database row-level security) | Roadmap Phase 8 decision |
| Hosting | Vercel and Neon Postgres, both in Singapore since 8 Dec 2026 | Deployment |

## 18. Product roadmap

| Release | Theme | Scope | Status |
| --- | --- | --- | --- |
| Release 1 (MVP) | Core garage | Sections 9.1 – 9.17 MVP rows; NFRs PR-201 – PR-216 | Built and deployed; pilot next |
| Pilot | Prove it with one garage | MVP exit criteria in the Business Overview (14.3); fixes from pilot feedback | Next |
| Release 2 | Grow | Section 12 | Planned. Order to follow pilot findings **[Confirm]** |
| Release 3 | Differentiate | PR-193 – PR-197 | Planned |
| Later | Opportunities | PR-081, PR-198, parts storefront, regional languages | Proposed |

**[Confirm]** Calendar dates. Neither the roadmap nor this document sets dates for Release 2 or 3.

## 19. Success metrics

Consistent with the Business Overview (section 16), with product-level measures added.

| Objective | Metric | Definition | Source in product |
| --- | --- | --- | --- |
| PO-1 | Paperless visits | Deliveries with a gate pass issued in CarVolf ÷ visits checked in | Gate passes, jobs |
| PO-1 | Visit completion | Visits reaching Delivered or RWR ÷ visits opened, per month | Jobs |
| PO-2 | Onboarding time | Days from garage creation to first job card | Garage, jobs |
| PO-3 | Module adoption | Share of paid garages using inventory, QC and estimates monthly | Activity |
| PO-3 | Free-to-paid conversion | Free garages on a paid plan within 90 days | Subscriptions |
| PO-4 | Billing corrections | Voided invoices ÷ issued invoices | Invoices |
| PO-4 | Stock discrepancies | Correction adjustments ÷ stock movements | Stock ledger |
| PO-5 | Dashboard use | Garage Admins opening Overview at least 4 days a week | Requires page-view analytics (not collected today) |
| PO-6 | Operator load | Active garages per CarVolf staff member | Console |
| Quality | Turnaround | Median hours from check-in to Ready for Delivery | Job events |
| Quality | QC first-pass rate | QC passes on first attempt ÷ QC checks | QC (shown on the QC page) |
| Quality | RWR rate | RWR visits ÷ visits | Jobs |
| Money | Collection rate | Paid value ÷ issued value in the period | Payments page |

**[Confirm]** Targets for each metric, and whether to add product analytics (page views, feature use) to measure PO-5.

## 20. Open items requiring confirmation

| # | Item | Section |
| --- | --- | --- |
| P-1 | Vision wording (shared with Business Overview C-2) | 2 |
| P-2 | Device assumptions per user group | 4 |
| P-3 | Personas validated by pilot research | 5 |
| P-4 | Whether expenses belong in CarVolf (M13, PR-131 – PR-134) | 8, 9.13 |
| P-5 | Release 2 order after pilot ranking | 14.2 |
| P-6 | Production database retention (PR-211) and region (PR-217) | 10 |
| P-7 | Minimum browser versions (PR-219) | 10 |
| P-8 | Metric targets and product analytics | 19 |
| P-9 | Release dates | 18 |
