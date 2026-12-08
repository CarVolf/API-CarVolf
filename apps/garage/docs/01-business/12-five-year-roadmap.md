# CarVolf: Five-Year Roadmap (Dec 2026 – Nov 2031)

| | |
| --- | --- |
| Document | 12 · Five-Year Roadmap |
| Version | 1.0 (draft for review) |
| Date | 6 Dec 2026 |
| Replaces | The status sections of [10 · MVP Status and Roadmap](10-mvp-status-and-roadmap.md) (23 Nov 2026). Monorepo, staging, automated migrations, console two-factor sign-in and the Android app have moved since then |
| Companion | [11 · Business Document](11-business-plan.md) |

### Conventions

| Label | Meaning |
| --- | --- |
| **Done** | Built and deployed |
| **Planned** | In the product requirements (Release 2 or Release 3) |
| **Proposed** | Added for the five-year view; needs a decision |
| **[Confirm]** | A date, target or scope choice for the owner |

Years run December to November, starting December 2026. Dates after the pilot are proposals; the order of Release 2 work is decided from what the pilot shows.

---

## 1. Summary

| Horizon | Theme | Outcome |
| --- | --- | --- |
| Now (Dec 2026) | MVP built | Release 1 live; monorepo, staging and console 2FA in place; Android app started |
| Dec 2026 – Feb 2027 | Prove it | Pilot-ready infrastructure; 1–3 garages run every visit for a month; prices tested |
| Year 1 · 2027 | Grow (Release 2) | Messaging, appointments, reports and GST exports, multi-branch, subscription payments, Android app v1; first city |
| Year 2 · 2028 | Scale | Customer payments, finance depth, e-invoicing, partner integrations and public API; several cities |
| Year 3 · 2029 | Differentiate (Release 3) | Workshop monitor, AI assistance, car owner booking, enterprise integrations, iOS app |
| Years 4–5 · 2030–31 | Expand | New garage segments, organisations and white label, marketplace and financial services with consent, new markets **[Confirm]** |

```mermaid
gantt
  title CarVolf five-year roadmap (proposed dates)
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Prove
  Pilot readiness :a1, 2026-12-01, 60d
  Pilot with 1-3 garages :a2, 2027-01-01, 90d
  section Year 1 Grow
  Messaging and reminders :b1, 2027-03-01, 120d
  Subscription payments :b2, 2027-04-01, 60d
  Android app v1 :b3, 2027-02-01, 150d
  Reports and GST exports :b4, 2027-04-01, 120d
  Appointments, pick and drop :b5, 2027-05-01, 90d
  Multi-branch and transfers :b6, 2027-07-01, 90d
  Memberships and campaigns :b7, 2027-08-01, 120d
  section Year 2 Scale
  Customer payments :c1, 2027-12-01, 180d
  Finance depth and e-invoice :c2, 2028-03-01, 180d
  Partner API and integrations :c3, 2028-05-01, 180d
  section Year 3 Differentiate
  Workshop monitor :d1, 2028-12-01, 120d
  AI assistance :d2, 2029-01-01, 270d
  Car owner booking :d3, 2029-04-01, 180d
  Enterprise and iOS :d4, 2029-06-01, 180d
  section Years 4-5 Expand
  New segments :e1, 2029-12-01, 365d
  Organisations and white label :e2, 2030-03-01, 270d
  Marketplace and financial services :e3, 2030-06-01, 365d
  New markets :e4, 2031-01-01, 330d
```

## 2. Where we stand (6 Dec 2026)

### 2.1 Built

| Area | Status |
| --- | --- |
| Release 1: service journey, customers and vehicles, GST billing, payments, inventory and purchasing, staff, roles, branches, dashboard, platform console | Done (13–14 Nov 2026) |
| Hardening: rate limits, security headers, Sentry, health check, tenant-isolation and audit tests, performance and accessibility passes, backup and restore scripts | Done |
| Monorepo BMS-CarVolf: two apps (Garage, Console) on shared database, config, authorization and UI packages | Done (2 Dec 2026) |
| Staging environment with its own database and demo data; releases staging → main | Done (3 Dec 2026) |
| Database migrations applied by the deploy | Done |
| Two-factor sign-in for CarVolf console staff; separate sessions and secrets per app | Done |
| Android app (Kotlin Multiplatform) and Mobile API v1 | Partial: app scaffolded, API designed, spike built |

### 2.2 Open before a paying pilot

| # | Gap | Why it matters |
| --- | --- | --- |
| G-1 | Production database and functions run in Singapore (since 8 Dec 2026), not India | Data residency for Indian garages |
| G-2 | Email (Resend) not switched on | Invites and password resets are shared by hand |
| G-3 | Daily encrypted backup not yet scheduled; restore drill not run on production | Recovery must be proven before real customer data **[Confirm]** |
| G-4 | Console screens still served from the garage app; Open Garage support needs a token hand-over between domains | Clean separation of the two apps (ADR 0001, phase 4) |
| G-5 | RBAC decisions G7 (default branch for unassigned staff) and G9 (Super-Admin-only console operations) | Permission matrix must be final before real staff use it |
| G-6 | Tablet touch targets, row links and phone lists; unused alert channels shown in settings | Technicians, gate staff and owners on phones and tablets |
| G-7 | Some business rules held only in code (one open visit, one open invoice, stock never negative) | Defence in depth for money and stock |

## 3. Prove it · Dec 2026 – Feb 2027

### 3.1 Pilot readiness (first 4–6 weeks)

| # | Work | Closes | Size |
| --- | --- | --- | --- |
| P-1 | Keep customer data in India. Step one done 8 Dec 2026: production moved from US East to Singapore (Neon `aws-ap-southeast-1`, Vercel `sin1`). Neon has no India region, so data in India needs a provider with Mumbai (`ap-south-1`) **[Confirm]** | G-1 | M |
| P-2 | Switch on Resend for invites, password reset and offer emails | G-2 | S |
| P-3 | Schedule the encrypted daily backup; run a restore drill on a production branch | G-3 | S |
| P-4 | Move the remaining console screens to `apps/volfconsole`; support-token hand-over | G-4 | M |
| P-5 | Decide G7 and G9; update the RBAC matrix | G-5 | S |
| P-6 | 48px tablet actions, row links, "Coming soon" on unused alert channels | G-6 | S |
| P-7 | Partial unique indexes and stock check constraints | G-7 | S |
| P-8 | Uptime monitor on `/api/health`; Sentry on in production | Monitoring | S |

### 3.2 The pilot (about 3 months, overlapping)

| Step | Detail |
| --- | --- |
| Select | 1–3 garages in one city, at least two segments **[Confirm city and garages]** |
| Onboard | Garage, branches, staff and logins created by CarVolf; opening stock loaded; one day of on-site training |
| Run | Every visit in CarVolf for a full month; weekly check-ins; a support channel |
| Measure | The five exit criteria (document 11, section 9.1); usage metrics (section 8 below); interviews ranking pain points |
| Price | Test Professional and Business prices and limits; record willingness to pay |
| Decide | Release 2 order; case study with the garage's permission |

## 4. Year 1 · Grow (Release 2) · Dec 2026 – Nov 2027

| Theme | Capabilities | Status |
| --- | --- | --- |
| Customer messaging | WhatsApp, SMS (DLT-registered) and email through an outbox; service and document reminders; vehicle-ready and invoice messages; estimate approval by link; payment reminders; consent per channel | Planned |
| Android app v1 | Job workflow, attendance, customers, vehicles and estimates on `/api/v1` with bearer tokens; Play Store release | Planned |
| Front office | Appointments converted to check-ins; pick and drop with drivers; leads | Planned |
| Owner reporting | Sales, collections, GST summary, stock valuation, turnaround; GSTR-1 export; activity log viewer; branch comparison | Planned |
| Multi-branch | Consolidated figures; inter-branch stock transfers | Planned |
| Retention | Memberships and coupons; campaigns; feedback and complaints | Planned |
| Staff | Attendance and leave; phone OTP sign-in | Planned |
| Monetisation | Subscription payments through a payment gateway; subscription invoices; add-on catalogue | Planned |
| Media | Private file storage for job card and inspection photos, vehicle documents, purchase bills | Planned |
| Platform | Vehicle-per-month limit enforced; garage-defined checklists | Planned |
| Engineering | Outbox and scheduled worker; trigram search; retention jobs; row-level security as a backstop; tenant-aware foreign keys | Planned |

Go-to-market: launch in the pilot city; referral programme; first channel partner (parts distributor or lubricant brand) **[Confirm]**.

## 5. Year 2 · Scale · Dec 2027 – Nov 2028

| Theme | Capabilities | Status |
| --- | --- | --- |
| Customer payments | Payment links, UPI intent and cards through a gateway partner; automatic reconciliation against invoices | Proposed |
| Finance depth | Credit notes and refunds; expenses with approval; supplier bills and payables; profit view | Proposed |
| Compliance | GST e-invoice (IRN) for garages above the threshold; financial-year invoice series | Proposed |
| Mobile | Phone layouts across the web app; Android app v2 for advisors and owners (approvals, dues, dashboard) | Proposed |
| Partner integrations | Send purchase orders to distributors; catalogue import; accounting exports (Tally and others) **[Confirm]** | Proposed |
| Public API | Versioned API with per-garage keys for partners | Proposed |
| Sales | Several cities; inside sales; partner channel at scale **[Confirm cities]** | Proposed |
| Engineering | Partition events, notifications and audit tables; read replica for reports; analytics warehouse | Proposed |

## 6. Year 3 · Differentiate (Release 3) · Dec 2028 – Nov 2029

| Theme | Capabilities | Status |
| --- | --- | --- |
| Workshop monitor | Live bay board and TV view: who is on which car, time in bay, delays | Planned |
| AI assistance | Estimate suggestions from symptoms and history; predictive maintenance from odometer and service history; parts demand forecasting and reorder suggestions | Planned |
| Car owner experience | Booking through a CarVolf listing; owner portal with service history, estimates and payments | Planned |
| Enterprise | Fleet, insurance and connected-car integrations; insurer claim workflow from inspections | Planned |
| Vehicle health | Health score per vehicle from inspections and services | Planned |
| iOS app | The Kotlin Multiplatform app shipped on iOS from the shared code | Proposed |
| Languages | Hindi and regional languages for staff screens | Proposed |

## 7. Years 4–5 · Expand · Dec 2029 – Nov 2031

All Proposed; each needs a decision after Year 3 results.

| Direction | What it means | Decision |
| --- | --- | --- |
| New garage segments | Two-wheeler workshops, body and paint shops, tyre and battery specialists, EV service centres, detailing studios | Which segments, in what order **[Confirm]** |
| Organisations and franchise networks | An organisation layer above garages: consolidated billing and reporting, shared catalogues and price lists | Demand from Year 2–3 enterprise accounts |
| White label | Large networks run CarVolf under their own brand | Commercial terms per network |
| Parts marketplace | Garages order from several distributors inside CarVolf, as a separate storefront | Partner economics |
| Financial services, with consent | Working capital for garages and customer EMI on large repairs, underwritten by licensed partners on invoice and collection history | Legal and RBI review; partner selection |
| Data products, anonymised and with consent | Service and parts demand insights for brands and insurers | Legal review under the DPDP Act |
| New markets | Countries with similar independent-garage markets: tax engine abstraction, currency, languages, local payments, data residency per country | Which markets **[Confirm]** |

## 8. Milestones and metrics

Targets are for the owner to set **[Confirm]**. Each metric can be measured from the product or finance data.

| Milestone | When (proposed) | Metric | Target |
| --- | --- | --- | --- |
| Pilot-ready | Jan 2027 | P-1 to P-8 done | 8 of 8 |
| Pilot complete | Feb 2027 | Exit criteria met | 5 of 5 |
| First paying garages | Mar 2027 | Pilot garages on a paid plan | **[Confirm]** |
| First city | Nov 2027 | Active garages (a job card in the last 30 days); MRR | **[Confirm]** |
| Release 2 complete | Nov 2027 | Garages using reminders; collection rate | **[Confirm]** |
| Multi-city | Nov 2028 | Paying garages; MRR; monthly churn | **[Confirm]** |
| Release 3 complete | Nov 2029 | Garages using AI estimates; bookings through the listing | **[Confirm]** |
| Expansion | Nov 2031 | Share of revenue from new segments and services | **[Confirm]** |

| Metric family | Metrics |
| --- | --- |
| Adoption | Active garages; job cards per garage per month; module adoption; app installs per garage |
| Revenue | Paying garages; MRR; free-to-paid conversion; average revenue per garage |
| Retention | Monthly churn; net revenue retention |
| Customer value | Collection rate; dues over 60 days; return-without-repair rate; stock accuracy |
| Operations | Onboarding time; support tickets per garage; uptime |

## 9. Team by phase

| Phase | Product and engineering | Go-to-market and operations |
| --- | --- | --- |
| Prove | Current team; DevOps and security work P-1 to P-8 | Pilot manager; on-site trainer |
| Year 1 | Mobile engineer (Kotlin Multiplatform); messaging and integrations engineer; QA | City sales; customer success and support |
| Year 2 | Payments and compliance engineer; data engineer | Partner manager; inside sales |
| Year 3 | Data science and ML; enterprise integrations; iOS | Enterprise sales |
| Years 4–5 | Platform team for organisations and white label; localisation | Market entry; risk and compliance for financial services |

Headcount and hiring dates **[Confirm]**.

## 10. Technical evolution

| Phase | Change |
| --- | --- |
| Prove | Production in Singapore (done), India region decided; email on; backups scheduled and drilled; console moved to its own app |
| Year 1 | `/api/v1` for mobile; outbox and scheduled worker; private file storage; trigram search; row-level security backstop; tenant-aware foreign keys |
| Year 2 | Public API with keys; payment gateway webhooks; read replica and analytics warehouse; table partitioning |
| Year 3 | ML service reading the warehouse; real-time bay board; iOS build of the shared app |
| Years 4–5 | Organisation layer; per-country deployments for data residency; tax engine for VAT and GST variants |

The modular monolith on Postgres stays the core. A workload is split into its own service only when it has different scaling or compliance needs (ML, payment webhooks, per-country data).

## 11. Dependencies and risks

| Dependency or risk | Affects | Mitigation |
| --- | --- | --- |
| Pilot results differ from assumptions | Year 1 order | Re-plan after the pilot; this roadmap is a starting point |
| WhatsApp/SMS onboarding and DLT template approval | Year 1 messaging | Start registration during the pilot |
| Payment gateway onboarding | Subscription and customer payments | Start in Q1 2027 |
| Play Store review and device variety | Android app v1 | Internal testing track with pilot garages first |
| Funding | Pace of Years 1–2 | Phase hiring against milestones in section 8 |
| Regulation: DPDP Act, GST e-invoicing, RBI rules for lending partners | Years 2–5 | Legal review before each data or financial product |
| Competition | Pricing and positioning | Competitor research before the city launch |

## 12. Decisions needed

| # | Decision | Needed by |
| --- | --- | --- |
| R-1 | Pilot city, garages and commercial terms | Dec 2026 |
| R-2 | Whether and when to move data from Singapore to India (a provider other than Neon) | Jan 2027 |
| R-3 | RBAC decisions G7 and G9 | Dec 2026 |
| R-4 | Targets for every milestone in section 8 | Dec 2026 |
| R-5 | Confirmed prices and plan limits | Feb 2027 |
| R-6 | Release 2 order after the pilot | Feb 2027 |
| R-7 | Messaging and payment providers | Q1 2027 |
| R-8 | Segments and markets for Years 4–5 | End of Year 3 |
