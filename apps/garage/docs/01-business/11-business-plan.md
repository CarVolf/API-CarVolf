# CarVolf: Business Document

| | |
| --- | --- |
| Document | 11 · Business Document |
| Product | CarVolf BOS (Business Operating System), deployed as **CarVolf Garage** and **CarVolf Console** |
| Version | 1.0 (draft for review) |
| Date | 6 Dec 2026 |
| Status | Draft. Items marked **[Confirm]** need a decision or data from the business owner |
| Builds on | [01 · Business Overview](01-business-overview.md), [09 · Partner and Investor Brief](09-partner-investor-brief.md), [10 · MVP Status and Roadmap](10-mvp-status-and-roadmap.md). Where this document and those differ on current status, this one is newer (6 Dec 2026) |
| Companion | [12 · Five-Year Roadmap](12-five-year-roadmap.md) |

### Ground rules for this document

Every statement about the product comes from the code and documents in this repository. No market sizes, competitor names, customer counts or revenue figures are invented: where a business document would normally contain them, the gap is marked **[Confirm]** with what needs to be collected.

---

## 1. Executive summary

CarVolf is a subscription software platform for car service garages in India. It runs a garage's whole working day in one system: every vehicle's visit from check-in to a verified gate pass, plus customers, vehicles, parts inventory, purchasing, GST billing, payments, staff and branches. CarVolf, the company, runs a separate platform console to onboard garages, sell plans and maintain the master data every garage shares.

Release 1 is built and deployed at garage.carvolf.com. The engineering hardening is done, the code now lives in one monorepo with separate staging and production environments, and an Android app is in development. The next milestone is a pilot with one to three garages.

| Item | Summary |
| --- | --- |
| Problem | Independent garages run multi-step, multi-person jobs on paper, spreadsheets or billing-only software. Money and stock leak at every hand-off |
| Solution | One Job ID follows each vehicle through check-in, inspection, estimate, job card, quality control, GST invoice, payment and gate pass, with a control at every step |
| Customer | Independent and multi-brand car garages in India, from single workshops to multi-branch businesses |
| Model | SaaS subscription: Free, Professional (₹2,999/month), Business (₹4,999/month), Enterprise (by contract) **[Confirm prices]** |
| Stage | Release 1 live; pilot readiness in progress; no paying customers yet |
| Next 12 months | Run the pilot, convert pilot garages to paid plans, launch in a first city, ship Release 2 (messaging, appointments, reports, payments) |
| Ask | **[Confirm: amount, instrument and use of funds]** |

## 2. Company and product

### 2.1 The company

| | |
| --- | --- |
| Legal entity, registered office, founding date | **[Confirm]** |
| Founders and team | **[Confirm]** |
| Domain | carvolf.com |
| Brand colours | CarVolf blue #1C70D4 and red #FF1619 |

### 2.2 The product family

| Product | Who uses it | Status |
| --- | --- | --- |
| CarVolf Garage (garage.carvolf.com) | Garage owners, managers, service advisors, technicians, QC inspectors, receptionists, store keepers, accountants | Available. Release 1 in production |
| CarVolf Console (volfconsole.carvolf.com) | CarVolf staff: Super Admins and Admins | Available. Requires an authenticator app (two-factor sign-in) |
| CarVolf BMS Android app | Technicians and floor staff: job workflow, attendance, customers, vehicles and estimates | Partial. Kotlin Multiplatform app started; Mobile API v1 designed, spike built |
| Car owner touchpoints | Vehicle owners: QR sticker with public service history, gate pass | Available. Booking and owner portal are Planned for Release 3 |

**[Confirm]** the product name used in sales material: CarVolf BOS or CarVolf Garage.

## 3. Vision and mission

**Vision.** Every independent garage in India runs on a system as good as a dealership's, at a price a single workshop can afford.

**Mission.** Give garage owners control of each vehicle's visit, and the money and parts tied to it, from arrival to the gate.

## 4. The problem

Garages handle a high volume of small jobs, each passing through several people (advisor, technician, store keeper, accountant) with parts moving in and out and money collected at the end. Without a system built for that flow:

| Problem | What it costs the owner |
| --- | --- |
| Each vehicle's state lives on paper or in people's heads | No view of what is in the workshop, waiting for parts or ready to leave |
| Estimates and approvals are informal | Disputes at billing time; discounts given to settle them |
| Parts used are not tied to stock | Stock drifts; losses go unnoticed |
| Invoices are made separately or by hand | Slow billing; GST errors (CGST/SGST/IGST, HSN/SAC) |
| Vehicles can leave without payment | Bad debt and write-offs |
| Customers who decline work are not followed up | Lost repeat business |
| Several branches and no single view | The owner cannot manage what they cannot see |

These problems are drawn from the product's design and the original prototype. **[Confirm]** them through pilot interviews before quoting them as research findings.

## 5. The solution

```mermaid
flowchart LR
  A[Check-In<br/>Job ID, odometer, complaint] --> B[Inspection]
  B --> C[Estimate<br/>versioned, approved]
  C --> D[Job Card<br/>engineer, bay, parts reserved]
  D --> E[Quality Control]
  E --> F[GST Invoice<br/>UPI QR]
  F --> G[Payment<br/>or approved Pay Later]
  G --> H[Gate Pass<br/>verified by QR or code]
```

| Control | What it prevents |
| --- | --- |
| Versioned estimates with recorded customer approval | Billing disputes |
| Parts reserved on the job card and issued through one stock ledger | Stock loss and phantom stock |
| Quality check before delivery, with rework on failure | Comebacks at the garage's cost |
| Invoice drafted from the job card; issued invoices locked (void and reissue only); gap-free numbering | GST errors and tampering |
| Vehicle released only when paid or Pay Later is approved; gate pass verified at the gate | Vehicles leaving unpaid |
| Return-without-repair tracking with reason and follow-up | Lost customers |
| Role rights per module and branch; activity log of every change | Staff misuse |

Around the visit, Release 1 also covers customers and vehicles with ownership history, a parts catalogue with compatibility, suppliers and purchase orders, outstanding dues by age, counter sales, staff with optional logins, eight editable role templates, branches with bays, an owner dashboard and CSV export on every list.

## 6. Market and customers

### 6.1 Market

| Item | Status |
| --- | --- |
| Geography | India. The product is India-specific by design (GST, UPI, Indian financial year and formats) |
| Customer | Car service and repair garages: independent, multi-brand, multi-branch |
| Number of garages and software spend | **[Confirm from a cited source]** |
| Segment sizes and willingness to pay | **[Confirm from research and pilot pricing tests]** |

### 6.2 Customer segments

| Segment | Profile | Plan fit | Product fit today |
| --- | --- | --- | --- |
| Small independent garage | Owner-operated, one location | Free or Professional | Strong |
| Medium workshop | One location; separate advisors, technicians, QC and stores | Professional | Strong |
| Multi-branch business | 2–5 locations | Business | Partial: consolidated reports and stock transfers are on the Year 1 roadmap |
| Chains and fleet operators | Many locations, integrations | Enterprise | Limited until integrations ship |

### 6.3 Users inside a garage

| Role | What CarVolf gives them |
| --- | --- |
| Garage Admin (owner) | Dashboard, dues, staff, roles, branches, settings, every module |
| Garage Manager | Workshop status, approvals, Pay Later decisions |
| Service Advisor | Check-in, inspection, estimates, customer communication |
| Technician | Job Cards (their landing page), tasks and parts on their jobs |
| QC Inspector | Quality checks and rework |
| Receptionist | Check-in, customers, vehicles, appointments when they ship |
| Store Keeper | Parts, stock, purchase orders, Part In |
| Accountant | Invoices, payments, receipts, outstanding dues |

## 7. Why CarVolf

| Dimension | CarVolf's position |
| --- | --- |
| Workflow depth | The whole visit with a control at each step, not only billing |
| Built for India | GST engine (CGST/SGST/IGST by place of supply, HSN/SAC), payment memo, UPI QR, Indian financial year and amount in words |
| Owner control | Gate pass, stock ledger, audit log, per-person and per-branch permissions |
| Starts free | Free plan with limits, then two published paid tiers |
| Low cost to serve | Garages onboarded from a console wizard; master data (vehicles, services, parts categories, locations) maintained once for all garages |
| No installation | Web app on counter PCs, tablets and phones; Android app for the workshop floor in development |
| Security | Tenant isolation on every query and tested; two-factor sign-in for CarVolf staff; separate sessions per app; rate limits and strict security headers |

### 7.1 Competition

The repository holds no competitor research and this document names no competitors. **[Confirm]** 3–5 competitors in the Indian garage software market and complete this table before any comparison is used externally:

| Field to collect | Why it matters |
| --- | --- |
| Product, company, target segment | Overlap with our segments |
| Pricing and free tier | Position against ₹0 / ₹2,999 / ₹4,999 |
| Coverage of check-in to gate pass | Our core differentiator |
| GST, UPI, inventory depth, multi-branch | Baseline for Indian garages |
| Customer engagement (WhatsApp, reminders, memberships) | Our Year 1 priority |
| Web, mobile or desktop | A buying criterion for small garages |

## 8. Business model

### 8.1 Subscription plans (current configuration)

Prices and limits come from the seeded plan catalogue and can be changed by CarVolf staff in the console. None has been tested with customers. **[Confirm]** after the pilot.

| Plan | Monthly | Yearly (per month) | Branches | Staff | Vehicles a month | Modules |
| --- | --- | --- | --- | --- | --- | --- |
| Free | ₹0 | ₹0 | 1 | 2 | 25 | Core service journey, records, invoices, payments, staff, settings |
| Professional | ₹2,999 | ₹2,490 | 1 | 15 | 500 | Core plus inventory, QC and new modules as they ship |
| Business | ₹4,999 | ₹4,150 | 5 | 50 | 2,500 | Professional plus activity logs |
| Enterprise | By contract | By contract | Unlimited | Unlimited | Unlimited | All modules and integrations |

Every plan has a 14-day trial by default. CarVolf can switch individual modules on or off for any garage regardless of plan.

### 8.2 Revenue streams

| Stream | Description | Timing |
| --- | --- | --- |
| Subscriptions | Monthly or yearly plan fees | Now (collected manually until the payment gateway ships in Year 1) |
| Add-ons | Priced extras on a subscription; data model and console screens exist | Year 1 **[Confirm catalogue and prices]** |
| Messaging bundles | WhatsApp and SMS volumes for reminders and campaigns | Year 1 |
| Payment collection | Margin on car owner payments through a gateway partner | Year 2 |
| Enterprise contracts | Custom limits, integrations and support | Year 2 onwards |
| Partner revenue | Parts distributors, lubricant brands, insurers | Year 2 onwards |
| Marketplace and financial services | Parts ordering; garage working capital and customer EMI through licensed partners, with consent | Years 4–5, after legal review |

### 8.3 How revenue scales (arithmetic, not a forecast)

Monthly recurring revenue = paying garages × average monthly price. Using list prices only:

| Paying garages | All on Professional | All on Business |
| --- | --- | --- |
| 100 | ₹2.99 lakh a month | ₹5.00 lakh a month |
| 500 | ₹15.0 lakh a month | ₹25.0 lakh a month |
| 1,000 | ₹30.0 lakh a month | ₹50.0 lakh a month |

This ignores the free tier, yearly discounts, churn and plan mix. **[Confirm]** a financial model with stated assumptions once pilot conversion and pricing data exist.

### 8.4 Unit economics to track from day one

| Metric | Definition | Source |
| --- | --- | --- |
| Customer acquisition cost (CAC) | Sales and marketing spend ÷ new paying garages | Finance |
| Activation | Garages with a job card in their first 14 days | Product |
| Onboarding time | Days from garage creation to first job card | Product |
| Free-to-paid conversion | Free garages on a paid plan within 90 days | Product |
| Monthly churn | Paying garages lost in a month ÷ paying garages at the start | Product and finance |
| Cost to serve | Hosting, messaging and support per garage per month | Finance |
| Payback period | CAC ÷ monthly gross margin per garage | Finance |

## 9. Go-to-market

| Stage | Approach | Goal |
| --- | --- | --- |
| Pilot (Dec 2026 – Feb 2027) | 1–3 garages in one city, at least two segments; on-site onboarding and training; weekly check-ins | Meet the five exit criteria; test pricing; a case study |
| First city (2027) | Direct field sales and referrals; Free plan as the entry point | Repeatable onboarding in under a day |
| Channels (2027 onwards) | Partners who already visit garages: parts distributors, lubricant brands, accountants serving garages | Lower acquisition cost |
| Multi-city (2028) | Inside sales plus partner channel; city playbook | Several cities **[Confirm which]** |
| Enterprise (2029 onwards) | Multi-branch groups, chains, fleets, insurers | Higher revenue per account |

**[Confirm]** pilot city, pilot garages and commercial terms (free period, discount, or paid from day one).

### 9.1 Pilot exit criteria

| Criterion | How it is measured |
| --- | --- |
| The garage runs every visit in CarVolf for a full month | Job cards against the garage's own visit count |
| GST totals match the garage accountant's check | Monthly GST summary reconciled |
| Stock matches a physical count | Count against the stock ledger |
| No vehicle leaves without a verified gate pass | Gate verification log |
| The garage agrees to pay for a plan | Signed plan or written commitment |

## 10. Operations and technology

| Area | Today (6 Dec 2026) |
| --- | --- |
| Architecture | One monorepo (BMS-CarVolf) with two Next.js 16 apps (Garage and Console) and shared packages for database, access rules, UI and design tokens |
| Hosting | Vercel and Neon Postgres. Production runs in Singapore since 8 Dec 2026 (moved from US East). Data in India is a pilot-readiness item and needs a provider with a Mumbai region. No data-residency claim until it is done |
| Environments | Separate staging (own database, demo data only) and production; releases go staging → main by pull request |
| Data integrity | Money in exact paise; gap-free document numbers; issued invoices locked; stock only through a ledger; every change audited |
| Security | Tenant isolation enforced and tested on every query; console two-factor sign-in; separate sessions and secrets per app; rate limits; security headers |
| Reliability | Neon point-in-time restore, daily backup and restore-drill scripts, health checks, Sentry error tracking |
| Scale headroom | Tested on a 3.25-million-row dataset; list pages stay fast at large-garage volumes |
| Mobile | Android app (Kotlin Multiplatform, iOS later) on a versioned `/api/v1` that reuses the web app's rules, so the phone can do nothing the web cannot |

### 10.1 Customer support and onboarding

| Step | Owner |
| --- | --- |
| Garage, branches, staff and logins created via the console wizard | CarVolf onboarding |
| Opening stock and price list loaded | CarVolf with the store keeper |
| One day of on-site training | CarVolf trainer |
| Support channel (phone and WhatsApp) and response times | **[Confirm]** |

## 11. Team and organisation

| Function | Now | Next hires (proposed) |
| --- | --- | --- |
| Product and engineering | **[Confirm]** | Mobile engineer; messaging and integrations engineer; QA |
| Sales and partnerships | **[Confirm]** | City sales lead; partner manager |
| Customer success | **[Confirm]** | Pilot manager and on-site trainer; support executive |
| Finance, legal and compliance | **[Confirm]** | Part-time CA; DPDP Act and GST advisor |

Phasing of hires through Year 5 is in [12 · Five-Year Roadmap](12-five-year-roadmap.md), section 9.

## 12. Financial plan

No financial figures exist in the repository. The items below are what an investor or bank will ask for; each needs the owner's numbers.

| Item | Status |
| --- | --- |
| Spend to date and monthly burn | **[Confirm]** |
| Runway | **[Confirm]** |
| Pricing validated in pilot | Pending pilot (Feb 2027) |
| Five-year revenue model (garages, plan mix, churn, ARPU) | **[Confirm]** after pilot; milestone metrics are defined in document 12 |
| Cost model (hosting, messaging, sales, support per garage) | **[Confirm]** |
| Funding need and use of funds | **[Confirm]** |

## 13. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Garages do not adopt a new system | No revenue | Free plan; on-site onboarding; tablet and Android flows for the floor; measure activation weekly |
| Prices wrong for the market | Slow conversion or low revenue | Test prices in the pilot before publishing; yearly discount |
| Customer data outside India (Singapore) | Trust and DPDP Act expectations | Move production to an India region before the first paying garage **[Confirm]** |
| Email and messaging not connected | Manual invites and password resets; no reminders | Switch on Resend before the pilot; start WhatsApp/SMS DLT registration during the pilot |
| Key-person dependency on a small team | Delivery risk | Documentation (01–12), runbook, automated checks (`pnpm check`), shared credentials custody |
| Competitors with existing installed base | Price pressure | Competitor research before city launch; compete on workflow depth and owner control |
| Regulation (DPDP Act, GST e-invoicing, RBI rules for lending partners) | Delays to later revenue streams | Legal review before each data or financial product |
| Funding | Pace of Years 1–2 | Phase hiring against milestones |

## 14. Decisions needed

| # | Decision | Needed by |
| --- | --- | --- |
| D-1 | Pilot city, garages and commercial terms | Dec 2026 |
| D-2 | Product name in sales material | Before pilot materials |
| D-3 | Confirmed prices, limits and add-on catalogue | End of pilot (Feb 2027) |
| D-4 | Messaging (WhatsApp/SMS) and payment gateway providers | Q1 2027 |
| D-5 | Targets for each milestone in document 12 | Dec 2026 |
| D-6 | Funding plan and amount | **[Confirm]** |
| D-7 | Competitors to benchmark and who completes the research | Before city launch |
