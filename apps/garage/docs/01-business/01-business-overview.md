# CarVolf BOS: Business Requirements Document

| | |
| --- | --- |
| Document | 01 · Business Overview and Business Requirements |
| Product | CarVolf BOS (Business Operating System), built and deployed as **CarVolf Garage** |
| Version | 1.0 (draft for review) |
| Date | 23 Nov 2026 |
| Status | Draft. Items marked **[Confirm]** need a decision from the business owner |
| Source of truth | This repository: `src/config/modules.ts`, `src/config/role-templates.ts`, `scripts/lib/masters.ts` (plans), `docs/plan/roadmap.md`, `docs/plan/screens.md`, `docs/architecture/data-model.md`, and the live deployment at garage.carvolf.com |

### How to read this document

Every capability in this document is marked with one of three labels. They are not interchangeable.

| Label | Meaning | Evidence used |
| --- | --- | --- |
| **Available** | Built, tested and running in production today (Release 1) | Code in this repository and the live site |
| **Planned** | On the agreed roadmap (Release 2 or 3) but not built | `docs/plan/roadmap.md`, module registry entries with `release: 2` or `3` |
| **Opportunity** | Not on the roadmap; a possible future direction | Business judgement; needs validation |

No market statistics, customer counts or competitor facts appear here unless the repository contains them. Where a section would normally need such data, it says so and lists what to collect.

---

## 1. Executive summary

CarVolf BOS is a subscription software platform for car service garages in India. It runs a garage's daily operation in one system: a vehicle's visit from arrival to the gate pass, plus customers, vehicles, parts inventory, purchasing, GST billing, payments, staff and branches. CarVolf, the company, operates a separate platform console from which it onboards garages, sells subscription plans and maintains the shared master data every garage uses (vehicle makes and models, the service catalogue, locations and parts categories).

Release 1 is built and deployed. It covers the complete single-visit service journey (check-in, inspection, estimate, job card, quality control, invoice, payment, delivery with a verified gate pass) and the records, inventory, billing and administration a garage needs around it. The product is in pilot readiness: the engineering for Release 1 is complete, and the next milestone is running it with a first garage.

The business opportunity rests on three observations visible in the product's design choices:

1. Independent garages typically run on paper job cards, spreadsheets or generic billing software that does not follow a vehicle through the workshop.
2. Indian garages need GST-correct invoices (CGST/SGST/IGST, HSN/SAC codes, place of supply) and UPI collection as a baseline, not an add-on.
3. The owner's real risks are operational: a vehicle leaving unpaid, parts disappearing, work not being checked, and a customer walking away after an estimate. Release 1 addresses each of these with a specific control.

Revenue comes from tiered monthly or yearly subscriptions (Free, Professional, Business, Enterprise). Paid plans are priced at ₹2,999 and ₹4,999 a month in the current seed configuration; Enterprise is priced by contract. These prices are configuration, not validated market prices, and are marked for confirmation.

## 2. Company and product overview

### 2.1 Naming

| Term | Used for | Status |
| --- | --- | --- |
| CarVolf | The company and brand | In use |
| CarVolf BOS (Business Operating System) | The product positioning used in this document | **[Confirm]** Not yet used in the product UI or code |
| CarVolf Garage | The product name in the code, the app title, the login screen and the domain (garage.carvolf.com) | In use |

**[Confirm]** Whether "CarVolf BOS" replaces "CarVolf Garage" in the product, or is the company-level platform name with "CarVolf Garage" as the garage-facing product. The answer affects the logo lockup, the app title, documents and the website.

### 2.2 What the product is

Two applications on one platform:

| Application | Users | Purpose |
| --- | --- | --- |
| Garage app | Garage owners and their staff (Garage Admin, Manager, Service Advisor, Technician, QC Inspector, Receptionist, Store Keeper, Accountant) | Run the garage day to day |
| Platform console | CarVolf Super Admins and Admins | Onboard and approve garages, manage plans and module access, maintain master data, manage branding |

A third, small surface is public: each vehicle can carry a QR sticker that opens its service history without a login.

### 2.3 Current state of the product

| Area | State |
| --- | --- |
| Release 1 (core garage) | Built and deployed to production (garage.carvolf.com) |
| Engineering hardening | Done: rate limits, security headers, error tracking hooks, health check, tenant-isolation tests, performance pass, accessibility checks, operations runbook |
| Pilot with a first paying garage | Not yet run. Next milestone |
| Release 2 (grow) and Release 3 (differentiate) | Planned, not started |
| Data model | 66 tables covering tenancy, records, service journey, inventory, finance and platform administration |

## 3. Vision and mission

The repository does not contain an approved vision or mission statement. The drafts below are derived from the product's scope and design decisions. **[Confirm]** both before external use.

| | Draft |
| --- | --- |
| Vision | Every independent garage in India runs on the same quality of systems as a franchised dealer workshop. |
| Mission | Give garage owners one system that follows each vehicle from arrival to delivery, keeps billing GST-correct, protects stock and cash, and shows the owner how the business is doing, at a price an independent garage can pay monthly. |

## 4. Business objectives

| # | Objective | How the product supports it today | Measure (see section 16) |
| --- | --- | --- | --- |
| BO-1 | Get garages running their daily operation in CarVolf, not on paper | End-to-end visit flow on one Job ID; printable A4 job card, estimate, inspection report and invoice | Active garages, job cards per garage per month |
| BO-2 | Convert free users to paid plans | Free plan with limits (1 branch, 2 staff, 25 vehicles a month); plan comparison and upgrade request in the app | Free-to-paid conversion rate |
| BO-3 | Keep paying garages subscribed | Daily-use workflows, data held in CarVolf (customers, history, stock ledger) | Monthly churn, renewal rate |
| BO-4 | Grow revenue per garage over time | Higher plans include more modules and raise limits; add-ons are supported in the data model | Average revenue per garage |
| BO-5 | Operate many garages with a small CarVolf team | Self-contained provisioning wizard, shared master data, per-garage feature switches, approvals queue | Garages per CarVolf staff member, onboarding time |
| BO-6 | Earn the owner's trust with money and stock | Gap-free document numbers, audited changes, stock only changed through one ledger service, gate pass verification | Billing and stock discrepancies reported by pilot garages |

## 5. Problem statement

Independent and mid-sized garages carry out a high volume of small, multi-step jobs, each involving several people (advisor, technician, store keeper, accountant), parts that move in and out, and money collected at the end. Without a system built for that flow:

- The state of a vehicle lives in people's heads or on a paper card. The owner cannot see what is in the workshop, what is waiting for parts or what is ready to leave.
- Estimates, approvals and revisions are informal, so disputes arise at billing time.
- Parts used on a job are not tied to stock, so stock counts drift and losses go unnoticed.
- Invoices are produced in separate software or by hand, which is slow and error-prone for GST.
- Vehicles can leave the premises unpaid or without the owner's knowledge.
- Customers who decline work ("return without repair") are lost without follow-up.
- Multi-branch owners have no single view across branches.

**[Confirm]** This statement is inferred from the product design and the original prototype. It should be validated through interviews with pilot garages before it is used in sales material.

## 6. Target market and customer segments

### 6.1 Market

Car service and repair garages in India. The product is India-specific by design: Indian GST (CGST, SGST, IGST, HSN/SAC), the Indian financial year, Indian states and cities, Indian amount-in-words on invoices, UPI payment QR codes, Indian mobile numbers, Indian registration number formats and the Asia/Kolkata time zone.

No market sizing (number of garages, spend on software) exists in the repository. **[Confirm]** Commission or source market data before using any figures.

### 6.2 Customer segments

| Segment | Profile | Plan fit (current configuration) | Product fit today |
| --- | --- | --- | --- |
| S1 · Small independent garage | Owner-operated, 1 location, a handful of staff, mixed brands | Free (≤2 staff, ≤25 vehicles a month) or Professional (≤15 staff, ≤500 vehicles a month) | Strong: full single-location workflow is Available |
| S2 · Medium workshop | One location, larger team with separate advisors, technicians, QC and stores | Professional | Strong: roles, permissions, QC, inventory and purchasing are Available |
| S3 · Multi-branch garage business | 2–5 locations under one owner | Business (≤5 branches, ≤50 staff, ≤2,500 vehicles a month) | Partial: branches, branch switcher, per-branch stock and branch-scoped staff are Available; cross-branch comparison, inter-branch stock transfer and consolidated reports are Planned (Release 2) |
| S4 · Large chain or fleet operator | Many locations, custom terms, integrations | Enterprise (no limits, price by contract) | Limited: limits lift, but fleet, insurance and connected-car integrations are Planned (Release 3) |

**[Confirm]** Whether two-wheeler garages, body shops, tyre and battery specialists, and car detailing businesses are in scope. The vehicle master and service catalogue in the product today are for cars.

### 6.3 Users inside a garage

| Role (default template) | What they do in the product |
| --- | --- |
| Garage Admin | Everything, including staff, roles, settings and subscription. Every garage keeps at least one |
| Garage Manager | Daily operations across service, billing and inventory; views branches and settings |
| Service Advisor | Checks vehicles in, raises estimates, talks to customers, follows up returns |
| Technician | Works assigned job cards, updates progress and parts, marks work complete |
| QC Inspector | Runs the pass/fail checklist before a vehicle is ready for delivery |
| Receptionist | Customer records, bookings and pick-up/drop requests |
| Store Keeper | Parts catalogue, stock updates, purchase orders, suppliers |
| Accountant | Invoices, payments, outstanding dues and tax reports |

Roles are templates. Each garage can edit them, create its own, and override individual permissions for one person (view, edit, delete per module).

## 7. Garage owner pain points

Each pain point maps to the control in the product that addresses it. "Available" means the control exists in Release 1.

| # | Pain point | Product response | Status |
| --- | --- | --- | --- |
| P-1 | No visibility of what is in the workshop | Job Cards list by status (In Progress, Pending for Parts), Overview dashboard with active jobs, vehicles in workshop, workshop status and recent activity | Available |
| P-2 | Estimate disputes at billing | Versioned estimates with send, approve or reject; approval opens the job card; the invoice is drafted from the job card | Available |
| P-3 | Work not checked before handover | Quality Control step with pass/fail checklist and rework; optional per garage (Settings → Workflow) | Available |
| P-4 | Vehicles leaving unpaid | Delivery only after the bill is paid or explicitly allowed "Pay Later"; gate pass with a one-time code and QR verified at the gate | Available |
| P-5 | Stock losses and wrong counts | Every stock change goes through one ledger (receipts, job usage, adjustments with reasons); parts reserved for open job cards; low-stock alerts at reorder level; Part In log of everything received | Available |
| P-6 | GST billing errors | GST computed per line (CGST/SGST or IGST by place of supply), HSN/SAC codes, payment memo for non-GST collections, void and reissue instead of editing issued invoices | Available |
| P-7 | Chasing payments | Outstanding dues by age (0–30, 31–60, 61–90, 90+ days), Pay Later with due dates, receipts, overdue alerts | Available. Automated WhatsApp/SMS reminders are Planned |
| P-8 | Lost customers who declined work | Return Without Repair (RWR) tracking from any open stage, with reason, follow-up and hand-back; printable RWR report | Available |
| P-9 | Staff doing things they should not | Role templates, per-person overrides, module and branch scoping, activity log on changes | Available |
| P-10 | No customer-facing proof of service | QR sticker on the vehicle opens its service history; branded A4 documents with the garage's own icon | Available |
| P-11 | No single view across branches | Branch switcher and per-branch data | Partial. Consolidated multi-branch reporting is Planned |
| P-12 | Appointments and pick-up/drop handled by phone | Not in Release 1 | Planned (Release 2) |
| P-13 | Customer retention (reminders, memberships, campaigns) | Not in Release 1 | Planned (Release 2) |

**[Confirm]** The ranking of these pain points. Pilot interviews should establish which three matter most to each segment; that ranking should drive sales messaging and the Release 2 order.

## 8. Value proposition

| For | Value | Grounded in |
| --- | --- | --- |
| Garage owner | See the whole workshop and the day's money in one place; no vehicle leaves unpaid; stock is accounted for | Overview dashboard, gate pass control, stock ledger, outstanding ageing |
| Service advisor | One Job ID follows the vehicle; estimates, approvals and job cards connect without re-typing | Check-in → estimate → job card auto-creation rules |
| Technician | A clear list of assigned work with parts already reserved | Job card with engineer assignment and stock reservation |
| Accountant | GST-correct invoices and receipts generated from the work done, with UPI QR on the invoice | Invoice drafting from job card, GST engine, UPI QR, receipts |
| Store keeper | Parts reserved and issued against job cards; purchase orders raised from shortages; every receipt logged | Inventory, purchase orders with partial receipt, Part In |
| Car owner | A clear, branded invoice; a QR sticker showing service history | Printed documents, public vehicle history page |

## 9. Product positioning

**Positioning statement (draft, [Confirm]):** For independent and multi-brand garages in India that run on paper or generic billing software, CarVolf BOS is a workshop operating system that follows every vehicle from arrival to a verified gate pass, with GST billing, stock control and staff permissions built in, sold as a monthly subscription that starts free.

| Dimension | CarVolf's position | Evidence |
| --- | --- | --- |
| Category | Workshop management (garage operating system), not general accounting or a POS | Scope of Release 1 |
| Primary differentiator | The whole visit on one Job ID with controls at each step (QC, payment gate, gate pass verification) | Service journey design |
| Market fit | Built for Indian garages: GST, UPI, Indian formats | Billing and money modules |
| Price entry | Free plan, then two published paid tiers | Plan configuration |
| Delivery | Web app on any device; no installation | Deployment |

## 10. Business model and revenue streams

### 10.1 Subscription plans (current configuration)

Values are from the seeded plan catalogue (`scripts/lib/masters.ts`). CarVolf staff can change them in the platform console. **[Confirm]** all prices and limits; none have been validated with customers.

| Plan | Monthly price | Yearly price (per month, billed yearly) | Branches | Staff | Vehicles a month | Modules |
| --- | --- | --- | --- | --- | --- | --- |
| Free | ₹0 | ₹0 | 1 | 2 | 25 | Core: service journey, records, invoices, payments, staff, branches, settings |
| Professional | ₹2,999 | ₹2,490 | 1 | 15 | 500 | Core plus inventory, QC and the Release 2/3 modules as they ship |
| Business | ₹4,999 | ₹4,150 | 5 | 50 | 2,500 | Professional plus activity logs |
| Enterprise | By contract | By contract | Unlimited | Unlimited | Unlimited | All modules |

Every plan carries a 14-day trial setting by default. Each garage's modules can also be switched on or off individually by CarVolf (Garage Features), regardless of plan.

### 10.2 Revenue streams

| Stream | Description | Status |
| --- | --- | --- |
| Subscription fees | Monthly or yearly plan fees | Available as a model. Plan changes are requests handled by CarVolf; **no payment gateway** is integrated, so collection is outside the product today |
| Add-ons | Priced extras attached to a garage's subscription | Data model and console screens exist. **[Confirm]** which add-ons to sell and at what price |
| Enterprise contracts | Custom pricing, limits and integrations | Plan exists with contract pricing. Integrations are Planned (Release 3) |
| Online parts storefront | Selling parts to garages | Opportunity. The roadmap notes it would be a separate storefront |
| Payment processing margin | Earning on customer payments taken through CarVolf | Opportunity. Today payments are recorded only; UPI QR uses the garage's own UPI ID |
| Messaging bundles | Charging for WhatsApp/SMS volumes (reminders, campaigns) | Opportunity, dependent on the Release 2 messaging provider |
| Customer listing / bookings | Garages listed for car owners to book | Opportunity. "Customer self-booking via the CarVolf listing" is in Release 3 |

## 11. Competitor positioning

The repository contains no competitor research, and this document names no competitors. A comparison must be built from primary research before it is used.

**What to collect** for each competitor in the Indian garage software market:

| Field | Why it matters |
| --- | --- |
| Product name and company | Identification |
| Target segment (independent, multi-brand, chains, OEM dealers) | Overlap with S1–S4 |
| Pricing and free tier | Price positioning against ₹0 / ₹2,999 / ₹4,999 |
| Service journey coverage (check-in to gate pass) | Core differentiator check |
| GST and UPI support | Baseline for India |
| Inventory and purchasing depth | Store keeper value |
| Multi-branch support | S3 fit |
| Customer engagement (reminders, WhatsApp, memberships) | Release 2 priority |
| Deployment (web, mobile app, desktop) | Buying criterion for small garages |

**[Confirm]** Owner to nominate 3–5 competitors and a person to complete this table.

## 12. Business requirements

Requirements are written from the business's point of view. The **Status** column records whether the product meets each one today.

### 12.1 Service operations

| ID | Requirement | Status |
| --- | --- | --- |
| BR-SO-01 | Register a vehicle's arrival and give the visit one Job ID that follows it to delivery | Available |
| BR-SO-02 | Record a vehicle inspection and carry its findings into the job card | Available. Per-garage inspection checklists are a follow-up |
| BR-SO-03 | Prepare estimates with versions; record customer approval or rejection | Available |
| BR-SO-04 | Run job cards with services, parts, assigned engineer and status | Available |
| BR-SO-05 | Check work before handover, with rework when it fails | Available (optional per garage) |
| BR-SO-06 | Release a vehicle only when paid or explicitly allowed Pay Later, and verify the release at the gate | Available |
| BR-SO-07 | Track vehicles that return without repair, with reason and follow-up | Available |
| BR-SO-08 | Keep a history of completed jobs with what was billed and what is still due | Available |
| BR-SO-09 | Book appointments and manage pick-up and drop | Planned (Release 2) |
| BR-SO-10 | Show bay status on a workshop board | Planned (Release 3) |
| BR-SO-11 | Attach photos and files to job cards and vehicles | Planned. Image storage exists for logos only |

### 12.2 Customers and vehicles

| ID | Requirement | Status |
| --- | --- | --- |
| BR-CV-01 | Keep customer and vehicle records with duplicate checks | Available |
| BR-CV-02 | Support individual and business customers, with GSTIN for businesses | Available |
| BR-CV-03 | Use a shared vehicle master (makes, models, variants) | Available |
| BR-CV-04 | Give each vehicle a QR sticker opening its public service history | Available |
| BR-CV-05 | Send service reminders and run campaigns | Planned (Release 2) |
| BR-CV-06 | Offer memberships and coupons | Planned (Release 2) |
| BR-CV-07 | Collect feedback and complaints; manage leads | Planned (Release 2) |

### 12.3 Inventory and purchasing

| ID | Requirement | Status |
| --- | --- | --- |
| BR-IN-01 | Keep a parts catalogue with per-branch stock and a full movement ledger | Available |
| BR-IN-02 | Reserve parts for open job cards and issue them on use | Available |
| BR-IN-03 | Raise purchase orders, including from job card shortages, with partial receipt and cancellation | Available |
| BR-IN-04 | Record parts received without a purchase order | Available (Part In) |
| BR-IN-05 | Alert when stock falls to its reorder level | Available |
| BR-IN-06 | Move stock between branches | Planned (Release 2) |
| BR-IN-07 | Import a parts catalogue from a file | Planned (follow-up) |

### 12.4 Billing and payments

| ID | Requirement | Status |
| --- | --- | --- |
| BR-BP-01 | Issue GST tax invoices with CGST/SGST or IGST and HSN/SAC codes | Available |
| BR-BP-02 | Issue payment memos for non-GST collections | Available |
| BR-BP-03 | Sell parts or services without a job card (counter sale) | Available |
| BR-BP-04 | Record full, partial and Pay Later payments with receipts | Available |
| BR-BP-05 | Show a UPI QR on the invoice for the garage's own UPI ID | Available |
| BR-BP-06 | Track outstanding dues by age | Available |
| BR-BP-07 | Never reuse or skip document numbers; correct issued invoices by void and reissue | Available |
| BR-BP-08 | Refunds and credit notes | Planned |
| BR-BP-09 | Collect customer payments online through a gateway | Opportunity |
| BR-BP-10 | GST filing exports | Planned (Release 2) |

### 12.5 Administration, security and control

| ID | Requirement | Status |
| --- | --- | --- |
| BR-AD-01 | Control access by role, with per-person overrides | Available |
| BR-AD-02 | Keep a garage's data visible only to that garage | Available (enforced on every query, covered by isolation tests) |
| BR-AD-03 | Record who changed what | Available (activity log written with each change). An activity log viewer is Planned |
| BR-AD-04 | Manage branches with their own address, GSTIN and UPI ID | Available |
| BR-AD-05 | Brand printed documents with the garage's icon | Available |
| BR-AD-06 | Let each garage switch optional workflow steps (Check-In, Inspections, QC) on or off | Available |

### 12.6 Platform (CarVolf)

| ID | Requirement | Status |
| --- | --- | --- |
| BR-PL-01 | Onboard a garage in one guided flow (garage, main branch, roles, owner login, plan) | Available |
| BR-PL-02 | Approve changes garages request to sensitive business details (name, GSTIN) | Available |
| BR-PL-03 | Manage plans, plan access, subscriptions and add-ons | Available |
| BR-PL-04 | Switch modules on or off per garage | Available |
| BR-PL-05 | Maintain shared masters (vehicles, services, locations, parts categories and brands) | Available |
| BR-PL-06 | Manage CarVolf admin users with area-based access | Available |
| BR-PL-07 | Collect subscription payments in the product | Planned (Release 2) |
| BR-PL-08 | Send welcome and invite messages automatically | Planned. Invite links are shared manually today |

## 13. Product ecosystem

```
                       CarVolf (company)
                              │
                 ┌────────────┴────────────┐
          Platform console            Shared masters
   (garages, plans, approvals,   (vehicle, service, location,
    features, admins, branding)        parts categories)
                 │                          │
                 └────────────┬─────────────┘
                              ▼
                     Garage app (per garage)
   Service journey · Customers & vehicles · Inventory & purchasing
   Invoices & payments · Staff & roles · Branches · Settings
                              │
            ┌─────────────────┼──────────────────┐
            ▼                 ▼                  ▼
     Printed documents   Public vehicle page   Car owner
   (invoice, estimate,   (QR sticker →        (pays by UPI QR,
    job card, gate pass)  service history)     receives documents)
```

| Component | Status |
| --- | --- |
| Garage app (web, responsive for desktop, tablet and phone) | Available |
| Platform console | Available |
| Printed A4 documents and 4×6 gate pass | Available |
| Public vehicle history page (QR) | Available |
| Outbound messaging (email, WhatsApp, SMS) | Planned (Release 2) |
| Payment gateway (subscriptions; customer payments) | Planned for subscriptions (Release 2); Opportunity for customer payments |
| Native mobile app | Opportunity. Not on the roadmap |
| Car owner self-booking through a CarVolf listing | Planned (Release 3) |
| Fleet, insurance and connected-car integrations | Planned (Release 3, Enterprise) |

## 14. MVP business scope

The MVP is Release 1. It is defined as "a garage can run a complete vehicle visit end to end in CarVolf".

### 14.1 In scope (Available)

| Area | Included |
| --- | --- |
| Service journey | Check-In, Inspections, Estimates, Job Cards, Quality Control, Ready to Deliver (checklist, gate pass, gate verification), RWR, Completed Jobs |
| Records | Customers, Vehicles (with QR sticker), Staff and Roles (with per-person permissions), Branches and Bays, Garage Profile, Settings |
| Inventory | Parts Catalogue, stock ledger and adjustments, Part In, Suppliers, Purchase Orders |
| Finance | Invoices (job and counter sale; GST and payment memo), Payments, Outstandings, receipts |
| Overview | Dashboard with revenue, active jobs, workshop status, pending payments, engineer performance, alerts |
| Platform | Garage onboarding, approvals, plans and access, garage features, masters, admin users, branding, garage-side subscription page |

### 14.2 Out of scope for the MVP

| Item | Where it goes |
| --- | --- |
| Appointments, Pick & Drop | Release 2 |
| Reminders, campaigns, memberships, coupons, feedback, leads | Release 2 |
| Consolidated multi-branch reporting, inter-branch stock transfer | Release 2 |
| Reports module, GST filing exports, document library | Release 2 |
| WhatsApp/SMS/email sending | Release 2 |
| Online payments (gateway) | Release 2 for subscriptions; Opportunity for customer payments |
| Refunds and credit notes | Planned, release **[Confirm]** |
| Photos and attachments on job cards and vehicles | Planned, release **[Confirm]** |
| Workshop Monitor, AI features, integrations, white label | Release 3 |

### 14.3 MVP exit criteria

| Criterion | Evidence required |
| --- | --- |
| A pilot garage runs every visit for a full month in CarVolf | Job cards, invoices and gate passes for the month |
| GST totals match the garage's accountant's check | Signed-off sample of invoices |
| Stock counts match a physical count | Stock take at month end |
| No vehicle left without a verified gate pass | Gate pass log against deliveries |
| Pilot garage willing to pay for a plan | Signed order or payment **[Confirm]** the commercial terms of the pilot |

## 15. Short-term and long-term goals

| Horizon | Goal | Linked to |
| --- | --- | --- |
| Short term (pilot) | Run the pilot with one garage, fix what it finds, publish a case study | MVP exit criteria |
| Short term | Confirm pricing, plan limits and the name (CarVolf BOS vs CarVolf Garage) | Sections 2.1, 10 |
| Short term | Put in place the operational basics a paying customer expects: invoice for the subscription, support contact, data backup assurance | Runbook; Opportunity for billing |
| Medium term (Release 2) | Retention and growth features: reminders over WhatsApp/SMS, appointments, pick & drop, memberships, campaigns, reports, multi-branch consolidation, subscription payments in the product | Roadmap Release 2 |
| Long term (Release 3) | Differentiation: workshop monitor, AI-assisted estimates and maintenance predictions, car owner self-booking, fleet and insurance integrations, white label | Roadmap Release 3 |

**[Confirm]** Target dates for each horizon. The roadmap does not set calendar dates for Release 2 or 3.

## 16. Business success metrics

The product records most of the operational data needed for these metrics (job cards, invoices, payments, stock, activity). Subscription and acquisition metrics depend on billing and marketing data that is not in the product yet.

| Area | Metric | Definition | Data available in product |
| --- | --- | --- | --- |
| Adoption | Active garages | Garages with at least one job card in the last 30 days | Yes |
| Adoption | Usage depth | Job cards per active garage per month | Yes |
| Adoption | Module adoption | Share of active garages using inventory, QC, estimates | Yes |
| Revenue | Paying garages | Garages on a paid plan | Yes (subscription records) |
| Revenue | Monthly recurring revenue | Sum of active subscriptions, normalised to monthly | Partly. Plans and cycles are recorded; collections are not |
| Revenue | Free-to-paid conversion | Free garages that move to a paid plan within 90 days | Yes, from subscription history |
| Retention | Monthly churn | Paid garages that cancel or lapse in a month | Partly |
| Operations | Onboarding time | Days from garage creation to first job card | Yes |
| Customer value | Collection rate | Paid value of invoices issued in a period | Yes (shown on the Payments page) |
| Customer value | Outstanding over 60 days | Value of dues aged 61+ days | Yes |
| Customer value | RWR rate | Returns without repair as a share of visits | Yes |
| Support | Issues per garage | Support tickets per active garage per month | No. Needs a support tool |

**[Confirm]** Target values for each metric. None are set in the repository.

## 17. Business assumptions

| # | Assumption | Basis | Validation needed |
| --- | --- | --- | --- |
| A-1 | Garages will pay a monthly fee for software that runs their operation | Subscription model chosen | Pilot willingness to pay |
| A-2 | ₹2,999 and ₹4,999 a month are acceptable prices for S1–S3 | Seed configuration only | Price testing with 10+ garages |
| A-3 | A web app on shared counter PCs, tablets and phones is acceptable; no native app is required | Responsive web design | Pilot feedback |
| A-4 | Garages are willing to share data with a cloud service | Product is cloud-only | Sales conversations; data protection terms |
| A-5 | Staff will use individual logins | Per-person roles and audit | Pilot observation |
| A-6 | GST rules implemented cover the garages' needs | GST engine (CGST/SGST/IGST, payment memo) | Accountant sign-off at pilot |
| A-7 | A free tier drives acquisition rather than replacing paid use | Free plan limits | Conversion data after launch |
| A-8 | Garages accept CarVolf approval for changes to sensitive details (name, GSTIN) | Approvals workflow | Pilot feedback |
| A-9 | Manual sharing of invite links (for example over WhatsApp) is acceptable until automated messaging exists | Current behaviour | Pilot feedback |

## 18. Business risks and constraints

### 18.1 Risks

| # | Risk | Impact | Mitigation |
| --- | --- | --- | --- |
| R-1 | Low adoption by staff used to paper | Garage stops using the product | Pilot support; optional workflow steps keep it simple; printable documents match familiar paper |
| R-2 | Pricing set without market evidence | Lost deals or lost revenue | Validate pricing during the pilot and with prospects (A-2) |
| R-3 | No payment gateway for subscriptions | Manual collection, delays, churn by non-payment | Release 2 gateway; interim invoicing process **[Confirm]** |
| R-4 | No outbound messaging | Reminders and invites rely on staff | Release 2 provider; manual sharing in the meantime |
| R-5 | GST or tax rule change | Incorrect invoices | Rates are configurable per garage; monitor GST notifications |
| R-6 | Data loss or outage | Loss of trust | Backups, restore drill and monitoring in the runbook; Sentry error tracking available |
| R-7 | Competitor response or an incumbent with a lower price | Slower growth | Competitor research (section 11); focus on the service-journey controls |
| R-8 | Single pilot garage not representative | Product decisions skewed | Pilot with more than one segment as soon as practical |
| R-9 | Hosting region | Data residency questions from customers | Production runs in Singapore (`aws-ap-southeast-1`) since 8 Dec 2026, moved from US East. Data is still outside India, and Neon has no India region. **[Confirm]** whether to move to an India region before making any residency claims |

### 18.2 Constraints

| Constraint | Detail |
| --- | --- |
| Geography | India only (GST, UPI, Indian formats, Asia/Kolkata) |
| Vehicle type | Cars (vehicle master and service catalogue) |
| Payments | Recorded in the product, not processed; UPI QR uses the garage's own UPI ID |
| Messaging | None sent by the product today; gate pass code is shown to staff, not sent by SMS (by design) |
| Files | Image upload exists for brand and garage icons and covers only |
| Team | Small CarVolf team; the platform console is designed for self-service onboarding to keep operating cost low |

## 19. Open items requiring confirmation

| # | Item | Section |
| --- | --- | --- |
| C-1 | Product name: CarVolf BOS or CarVolf Garage | 2.1 |
| C-2 | Vision and mission wording | 3 |
| C-3 | Problem statement validated by garage interviews | 5 |
| C-4 | Market sizing source | 6.1 |
| C-5 | Segments in scope (two-wheelers, body shops, specialists) | 6.2 |
| C-6 | Pain point ranking per segment | 7 |
| C-7 | Positioning statement | 9 |
| C-8 | Plan prices, limits and add-ons | 10 |
| C-9 | Competitor list and research owner | 11 |
| C-10 | Release for refunds, credit notes and attachments | 14.2 |
| C-11 | Pilot commercial terms | 14.3 |
| C-12 | Dates for each goal horizon | 15 |
| C-13 | Metric targets | 16 |
| C-14 | Interim subscription billing process | 18.1 |
| C-15 | Move the production database from Singapore to an India region | 18.1 |
