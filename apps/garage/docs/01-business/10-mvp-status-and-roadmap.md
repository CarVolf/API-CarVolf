# CarVolf BOS: MVP Status and 3–5 Year Roadmap

| | |
| --- | --- |
| Document | 10 · MVP Status and Roadmap |
| Version | 1.0 (draft for review) |
| Date | 23 Nov 2026 |
| Based on | [docs/plan/roadmap.md](../plan/roadmap.md) (build plan), [01 · Business Overview](01-business-overview.md), [02 · Product Requirements](02-product-requirements.md), [05 · Functional Specification](../02-product-ux/05-functional-specification.md), [06 · UI/UX](../02-product-ux/06-ui-ux-specification.md), [07 · Technical Architecture](../03-technical/07-technical-architecture.md), [08 · Database Design](../03-technical/08-database-design.md) |

### Conventions

| Label | Meaning |
| --- | --- |
| **Done** | Built and deployed |
| **Planned** | In the PRD roadmap (Release 2 or Release 3) |
| **Proposed** | Added by this document for the 3–5 year expansion; needs a decision |
| **[Confirm]** | Dates, targets and scope choices for the owner |

Calendar years run from December 2026. Dates are proposals: the build plan sets no dates after Release 1. Targets are left for the owner to set; the metric for each milestone is defined so it can be measured from day one.

---

## 1. Summary

| Horizon | Theme | Outcome |
| --- | --- | --- |
| Now (Nov 2026) | **MVP built** | Release 1 live at garage.carvolf.com; engineering hardening done; pilot not yet run |
| Next 3 months | **Prove it** | Pilot-ready infrastructure; 1–3 pilot garages run every visit for a month; pricing tested |
| Year 1 | **Grow** (Release 2) | Customer messaging, appointments, reports and GST exports, multi-branch, subscription payments; first city cluster |
| Year 2 | **Scale** | Payments and partner integrations, mobile experience, finance depth (credit notes, expenses, profit); several cities |
| Year 3 | **Differentiate** (Release 3) | Workshop monitor, AI assistance, car owner booking, enterprise integrations |
| Years 4–5 | **Expand** | New garage segments, organisations and white label, financial and data services with consent, markets beyond India **[Confirm]** |

```mermaid
gantt
  title CarVolf roadmap (proposed dates)
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Prove
  Pilot readiness :t1, 2026-12-01, 60d
  Pilot with 1-3 garages :t2, 2027-01-01, 90d
  section Year 1 Grow
  Messaging and reminders :t3, 2027-03-01, 120d
  Subscription payments :t4, 2027-04-01, 60d
  Reports and GST exports :t5, 2027-04-01, 120d
  Appointments and pick and drop :t6, 2027-05-01, 90d
  Multi-branch and transfers :t7, 2027-07-01, 90d
  Memberships and campaigns :t8, 2027-08-01, 120d
  section Year 2 Scale
  Customer payments and partners :t9, 2027-12-01, 180d
  Mobile experience :t10, 2028-01-01, 180d
  Finance depth :t11, 2028-03-01, 150d
  section Year 3 Differentiate
  Workshop monitor :t12, 2028-12-01, 120d
  AI assistance :t13, 2029-01-01, 270d
  Car owner booking :t14, 2029-04-01, 180d
  Enterprise integrations :t15, 2029-06-01, 180d
  section Years 4-5 Expand
  New segments :t16, 2029-12-01, 365d
  Organisations and white label :t17, 2030-03-01, 270d
  Financial and data services :t18, 2030-06-01, 365d
  New markets :t19, 2031-01-01, 330d
```

## 2. Where the MVP stands today

### 2.1 What is built (Release 1, phases 1–7 done 13–14 Nov 2026; phase 8 engineering done)

| Area | Built | Status |
| --- | --- | --- |
| Service journey | Check-In, Inspections, Estimates (versioned), Job Cards (tasks, parts reservation, engineer, bay), Quality Control, Ready to Deliver (handover checklist, gate pass, gate verification by QR or code), Return Without Repair, Completed Jobs | Done |
| Customers and vehicles | Customers, vehicles with ownership history, document reminders shown, QR sticker and public service history | Done |
| Billing | GST tax invoices and payment memos, counter sales, void and reissue, UPI QR, payments across invoices, receipts, Pay Later, outstanding ageing | Done |
| Inventory | Parts catalogue with compatibility, per-branch stock ledger, reservations, adjustments, Part In, suppliers, purchase orders with partial receipt and shortage POs | Done |
| People and setup | Staff with optional logins, role templates with six rights per module, per-person overrides, branches with bays, settings (workflow, tax, documents, alerts, numbering) | Done |
| Owner view | Dashboard (revenue, active jobs, workshop status, dues, engineer performance), CSV exports on every list, in-app notifications and alerts | Done |
| Platform | Garage onboarding wizard, approvals, plans and access, per-garage features, shared masters, admin users with areas, support mode, branding | Done |
| Engineering | Rate limits, security headers, Sentry hooks, health check, tenant-isolation tests, audit coverage tests, performance pass, accessibility pass, backup and restore scripts | Done |
| Documentation | Business, product, UX, technical and database documents (01–10) | Done |

### 2.2 What is not done before a paying pilot

Collected from documents 05–08. These are the gaps that matter most for the first paying garages.

| # | Gap | Why it matters | Reference |
| --- | --- | --- | --- |
| G-1 | Production database in Singapore (since 8 Dec 2026), not India | Data residency expectations | 07: TR-12, IMP-16 |
| G-2 | No staging environment | Every change meets live data first | 07: TR-01, IMP-01 |
| G-3 | No email delivery (invites, password reset) | Admins share links by hand; no self-service reset | 07: IMP-03 |
| G-4 | Migrations applied by hand | Risk of a forgotten or out-of-order migration | 07: IMP-02 |
| G-5 | Daily backup job not proven scheduled; restore drill only on synthetic data | Recovery not demonstrated on real data | 07: IMP-09 |
| G-6 | No two-factor sign-in for CarVolf admins | A console account can change any garage | 07: IMP-06 |
| G-7 | Fix not merged: build without runtime secrets (branch `Sufiyan/lazy-env-build`) | Build failures on Vercel | 07: IMP-12 |
| G-8 | Tablet buttons below 48px; table rows not links; phone lists hard to use | Technicians, gate staff and owners on phones | 06: UXR-04, UXR-07, UXR-05 |
| G-9 | Alert settings show email, WhatsApp and SMS that do nothing yet | Sets false expectations | 06: UXR-18 |
| G-10 | Business rules held only in code (one open visit, one open invoice, stock never negative) | Defence in depth for money and stock | 08: DBR-04, DBR-05 |

### 2.3 MVP exit criteria and status

| Criterion | Status |
| --- | --- |
| A pilot garage runs every visit for a full month in CarVolf | Not started |
| GST totals match the garage accountant's check | Not started |
| Stock counts match a physical count | Not started |
| No vehicle left without a verified gate pass | Not started |
| The pilot garage is willing to pay for a plan | Not started **[Confirm pilot terms]** |

## 3. Next 3 months: prove it (Dec 2026 – Feb 2027)

### 3.1 Pilot readiness (first 4–6 weeks)

| # | Work | Closes | Effort |
| --- | --- | --- | --- |
| P-1 | Move production to India. Step one done 8 Dec 2026: US East to Singapore (Neon `aws-ap-southeast-1`, Vercel `sin1`). Neon has no India region, so the last step needs a provider with Mumbai (`ap-south-1`) **[Confirm]** | G-1 | M |
| P-2 | Staging environment on a Neon branch with its own secrets and domain | G-2 | S–M |
| P-3 | Transactional email for invites and password reset | G-3 | M |
| P-4 | CI runs migrations before promoting the deployment | G-4 | M |
| P-5 | Schedule the encrypted daily backup; run a restore drill on a production branch | G-5 | S |
| P-6 | TOTP two-factor sign-in for console admins | G-6 | S |
| P-7 | Merge the build fix; settle one repository for CI and deploys; update the runbook | G-7 | S |
| P-8 | 48px tablet actions; row links; label unused alert channels "Coming soon" | G-8, G-9 | S |
| P-9 | Database guards: partial unique indexes and stock check constraints | G-10 | S |
| P-10 | Uptime monitor on `/api/health`; Sentry on in production | Monitoring | S |

### 3.2 The pilot (about 3 months, overlapping)

| Step | Detail |
| --- | --- |
| Select | 1–3 garages in one city, covering at least two segments (small independent, medium workshop) **[Confirm city and garages]** |
| Onboard | Garage, branch, staff and logins created by CarVolf; opening stock loaded; one day of on-site training |
| Run | Every visit in CarVolf for a full month; weekly check-ins; a support channel |
| Measure | Exit criteria (2.3); usage metrics (section 9); interviews to rank pain points (BRD C-3, C-6) |
| Price | Test the Professional and Business prices and limits; record willingness to pay (BRD A-2) |
| Decide | Release 2 order from what the pilot shows; publish a case study with the garage's permission |

## 4. Roadmap principles

1. **Earn trust with money and stock first.** Nothing ships that weakens GST correctness, the stock ledger or the payment gate.
2. **Retention before reach.** Year 1 adds the features that make garages stay (reminders, appointments, reports) before features that bring new segments.
3. **One platform, many garages.** Shared masters, self-service onboarding and per-garage feature switches keep the cost to serve low as garage count grows.
4. **Data belongs to the garage.** Partner and financial services only with the garage's and the car owner's consent (DPDP Act).
5. **Extend the stack, don't replace it.** The modular monolith on Postgres scales to thousands of garages; split services only when a measured limit requires it (document 07).

## 5. Year 1: Grow (Release 2) · Dec 2026 – Nov 2027

PRD status: **Planned** unless marked Proposed.

| Theme | Capabilities | PRD / design |
| --- | --- | --- |
| Customer messaging | WhatsApp and SMS (DLT-registered) and email through an outbox; service and document reminders; vehicle-ready and invoice messages; estimate approval by link; payment reminders; consent per channel | PR-027, PR-066, PR-151; 07 IMP-03/04; 08 DB-103 – DB-105, DB-111 |
| Front office | Appointments converted to check-ins; pick and drop with drivers; leads | PR-191, PR-192, PR-029 |
| Owner reporting | Reports module (sales, collections, GST summary, stock valuation, turnaround); GSTR-1 export; document library; activity log viewer; branch comparison | PR-143 – PR-145, PR-082, PR-007 |
| Multi-branch | Consolidated figures, inter-branch stock transfers | PR-017, PR-018; 08 DB-108/109 |
| Retention | Memberships and coupons, campaigns, feedback and complaints | PR-028 |
| Staff | Attendance and leave, phone OTP sign-in | PR-097, PR-098 |
| Monetisation | Subscription payments in the product (payment gateway); invoices for the subscription | PR-180 |
| Media | Private file storage: job card and inspection photos, vehicle documents, PO bills | PR-037, PR-055, PR-115; 07 IMP-07 |
| Platform | Monthly vehicle limit enforced; welcome and invite messages; garage-defined checklists | PR-179, PR-181, PR-054 |
| Engineering | Outbox and scheduled worker, trigram search, retention jobs, row-level security as a backstop, tenant-aware foreign keys | 07 IMP-04/05/08/10; 08 DBR-01 – DBR-03 |

**Go-to-market:** first city cluster after the pilot; referral programme; first channel partner (parts distributor or lubricant brand) **[Confirm]**.

## 6. Year 2: Scale · Dec 2027 – Nov 2028

| Theme | Capabilities | Status |
| --- | --- | --- |
| Payments | Online collection from car owners (payment links, UPI intent, cards) through a gateway partner; automatic reconciliation against invoices | Proposed (PR-081) |
| Finance depth | Credit notes and refunds; expenses with categories and approval; profit view on the dashboard; supplier bills and payables | Planned / Proposed (PR-080, PR-131 – PR-134, PR-110; 08 DB-101/102, DB-106/107) |
| Compliance | GST e-invoice (IRN) for garages above the threshold; financial-year invoice series | Proposed (BR-108, BR-109) |
| Mobile experience | Phone card layouts and a technician view; installable app (PWA) with offline notice; evaluate a native technician app | Proposed (06 UXR-05/06/13; PR-198) |
| Partner integrations | Parts distributor ordering (send PO, catalogue import); accounting exports | Proposed (PR-106, BR-140) |
| Public API | Versioned API with per-garage keys for partners | Proposed (07 section 8) |
| Sales | Several cities; inside sales team; partner channel at scale | Proposed **[Confirm]** |
| Engineering | Database partitioning for notifications, events and audit; read replica for reports; data warehouse for analytics | Proposed (08 section 16) |

## 7. Year 3: Differentiate (Release 3) · Dec 2028 – Nov 2029

| Theme | Capabilities | Status |
| --- | --- | --- |
| Workshop monitor | Live bay board and TV view: who is on which car, time in bay, delays | Planned (PR-193) |
| AI assistance | Estimate suggestions from symptoms and history; predictive maintenance from vehicle history and odometer; parts demand forecasting and reorder suggestions; scheduling help | Planned (PR-194) |
| Car owner experience | Booking through a CarVolf listing; car owner portal with service history, estimates and payments | Planned (PR-195) |
| Enterprise | Fleet, insurance and connected-car integrations; insurer claim workflow from inspections | Planned (PR-196) |
| Vehicle health | Health score per vehicle from inspections and services | Planned (data-model R3 tables) |

## 8. Years 4–5: Expand · Dec 2029 – Nov 2031

All **Proposed**; each needs a decision after Year 3 results.

| Direction | What it means | Product work | Decision |
| --- | --- | --- | --- |
| New garage segments | Two-wheeler workshops, body and paint shops, tyre and battery specialists, EV service centres, detailing studios | Vehicle master for two-wheelers and EVs; segment-specific checklists, services and job card fields; EV battery health data | Which segments, in what order **[Confirm]** |
| Organisations and franchise networks | Groups that own several garages or run a franchise network | Organisation layer above garages (08 DB-110), consolidated billing and reporting, shared catalogues and price lists | Demand from Year 2 enterprise accounts |
| White label | Large networks or OEM-independent chains run CarVolf under their brand | Branding per organisation (already partly in the product: garage icon on documents) | PR-197 |
| Parts marketplace | Garages order parts from multiple distributors inside CarVolf | Supplier network, price comparison, order tracking; separate storefront (BRD 10.2) | Partner economics |
| Financial services (with consent) | Working capital and equipment finance for garages, underwritten by partners on invoice and collection history; customer EMI on large repairs | Consent, data-sharing APIs, lender integrations | Regulatory review; partner selection |
| Data products (anonymised, with consent) | Service and parts demand insights for brands and insurers | Aggregation pipeline, consent, anonymisation | Legal review under the DPDP Act |
| New markets | Countries with similar independent-garage markets | Tax engine abstraction (VAT/GST variants), currency, languages, local payments, data residency per country | Which markets **[Confirm]** |
| Languages | Hindi and regional languages for staff screens | Internationalisation of the UI | Pilot and Year 1 feedback |

## 9. Milestones and metrics

Targets are for the owner to set **[Confirm]**; each metric is measurable from the product or finance data (BRD section 16).

| Milestone | When (proposed) | Metric | Target |
| --- | --- | --- | --- |
| Pilot complete | Feb 2027 | All five exit criteria met | 5 of 5 |
| Paid pilot conversions | Mar 2027 | Pilot garages on a paid plan | **[Confirm]** |
| First city cluster | Nov 2027 | Active garages (a job card in the last 30 days) | **[Confirm]** |
| Release 2 complete | Nov 2027 | Garages using reminders; collection rate | **[Confirm]** |
| Multi-city | Nov 2028 | Paying garages; monthly recurring revenue; monthly churn | **[Confirm]** |
| Release 3 complete | Nov 2029 | Garages using AI estimates; bookings through the listing | **[Confirm]** |
| Expansion | Nov 2031 | Share of revenue from new segments and services | **[Confirm]** |

| Metric family | Metrics |
| --- | --- |
| Adoption | Active garages, job cards per garage per month, module adoption |
| Revenue | Paying garages, MRR, free-to-paid conversion, average revenue per garage |
| Retention | Monthly churn, net revenue retention |
| Customer value | Collection rate, dues over 60 days, RWR rate, stock accuracy |
| Operations | Onboarding time, support issues per garage, uptime |

## 10. Capabilities and team by phase

| Phase | Product and engineering | Go-to-market and operations |
| --- | --- | --- |
| Prove | Current team; DevOps and security tasks P-1 – P-10 | Pilot manager; on-site trainer |
| Year 1 | Messaging and integrations engineer; front-end for mobile layouts; QA | City sales; customer success and support |
| Year 2 | Payments and compliance engineer; data engineer | Partner manager; inside sales |
| Year 3 | Data science / ML; enterprise integrations | Enterprise sales |
| Years 4–5 | Platform team for organisations and white label; localisation | Market entry teams; risk and compliance for financial services |

Headcount and hiring dates **[Confirm]**.

## 11. Technical evolution

| Phase | Architecture change | Reference |
| --- | --- | --- |
| Prove | India region; staging; automated migrations; backups proven; admin 2FA | 07 IMP-01/02/06/09/16 |
| Year 1 | Outbox and scheduled worker; private file storage; trigram search; row-level security backstop; tenant-aware foreign keys; retention jobs | 07 IMP-04/05/07/08/10; 08 DBR-01 – DBR-08 |
| Year 2 | Public API with keys; payment gateway webhooks; read replica and analytics warehouse; table partitioning | 07 section 8; 08 section 16 |
| Year 3 | ML services for predictions (separate service reading the warehouse); real-time bay board (server-sent events or a managed realtime service) | Proposed |
| Years 4–5 | Organisation layer; per-country deployments for data residency; internationalised tax engine | 08 DB-110; proposed |

The modular monolith stays the core. New services are split out only for workloads with different scaling or compliance needs (ML, payments webhooks, per-country data).

## 12. Dependencies and risks

| Dependency or risk | Affects | Mitigation |
| --- | --- | --- |
| Pilot results differ from assumptions | Year 1 order | Re-plan after the pilot; this roadmap is a starting point |
| WhatsApp/SMS provider onboarding and DLT template approval | Year 1 messaging | Start registration during the pilot |
| Payment gateway onboarding | Subscription and customer payments | Start in Year 1 Q1 |
| Funding | Pace of Years 1–2 | Phase hiring against milestones (section 9) |
| Regulatory: DPDP Act, RBI rules for lending partners, GST e-invoicing | Years 2–5 | Legal review before each data or financial product |
| Competition | Pricing and positioning | Competitor research before the city launch (BRD section 11) |
| Data residency per market | New markets | Per-country deployment design before entry |

## 13. Decisions needed

| # | Decision | Needed by |
| --- | --- | --- |
| R-1 | Pilot city, garages and commercial terms | Dec 2026 |
| R-2 | Product name: CarVolf BOS or CarVolf Garage | Before pilot materials |
| R-3 | Confirmed prices and plan limits | End of pilot |
| R-4 | Release 2 order after the pilot | Feb 2027 |
| R-5 | Messaging and payment providers | Year 1 Q1 |
| R-6 | Segments for Years 4–5 and whether to enter markets beyond India | End of Year 3 |
| R-7 | Targets for every milestone in section 9 | Dec 2026 |
