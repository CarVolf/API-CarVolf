# CarVolf BOS: Partner and Investor Brief

| | |
| --- | --- |
| Document | 09 · Partner and Investor Brief |
| Audience | Prospective investors, strategic partners and channel partners |
| Version | 1.0 (draft for owner review before sharing) |
| Date | 23 Nov 2026 |
| Based on | [01 · Business Overview](01-business-overview.md), [02 · Product Requirements](02-product-requirements.md), [07 · Technical Architecture](../03-technical/07-technical-architecture.md), [10 · MVP Status and Roadmap](10-mvp-status-and-roadmap.md) |

### Before sharing this document

Everything stated as fact here is taken from the built product, its configuration or the companion documents. Items that need information the repository does not hold are marked **[To supply]** (market size, traction, team, funding) or **[Confirm]** (prices, names, terms). No market statistics, competitor claims or financial projections have been invented. Replace every marker before this document leaves the company.

| Marker | Items to resolve before sharing |
| --- | --- |
| [To supply] | Market sizing, pilot results, team, funding ask and use of funds, company details |
| [Confirm] | Product name, prices, pilot terms, data residency date |

---

## 1. At a glance

| | |
| --- | --- |
| Company | CarVolf **[To supply: legal entity, location, founding date]** |
| Product | CarVolf BOS (in the product today: **CarVolf Garage**), a garage operating system for car service workshops in India **[Confirm name]** |
| What it does | Runs a garage's whole day in one web app: each vehicle's visit from arrival to a verified gate pass, GST invoicing, payments, parts stock, purchasing, staff and branches |
| Who it is for | Independent and multi-brand car garages, from single workshops to multi-branch businesses |
| Business model | Software subscription: Free, Professional (₹2,999 a month), Business (₹4,999 a month), Enterprise (by contract) **[Confirm prices; not yet validated with customers]** |
| Stage | Release 1 built and live at garage.carvolf.com; engineering hardening done; **first pilot garage is the next milestone** |
| Traction | **[To supply after the pilot]** |
| Ask | **[To supply: amount, instrument, use of funds]** for investors; partnership models in section 10 for partners |

## 2. The problem

Independent garages run a high volume of small, multi-step jobs with several people involved (service advisor, technician, store keeper, accountant), parts moving in and out, and money collected at the end. Without a system built for that flow, owners face recurring, costly problems:

| Problem | What it costs the owner |
| --- | --- |
| The state of each vehicle lives on paper or in people's heads | No view of what is in the workshop, waiting for parts or ready to leave |
| Estimates and approvals are informal | Disputes at billing time; discounts given to settle them |
| Parts used are not tied to stock | Stock drifts; losses go unnoticed |
| Invoices are made separately or by hand | Slow billing; GST errors (CGST/SGST/IGST, HSN/SAC) |
| Vehicles can leave without payment | Bad debt and write-offs |
| Customers who decline work are not followed up | Lost repeat business |
| Several branches, no single view | The owner cannot manage what they cannot see |

These problems are inferred from the product's design and from the original prototype. **[Confirm]** with pilot interviews before quoting them as findings; the pilot plan (document 10) includes those interviews.

## 3. The solution

CarVolf follows every vehicle on **one Job ID**, from check-in to the gate, with a control at each step where money or trust leaks.

```mermaid
flowchart LR
  A[Check-In<br/>Job ID, odometer, complaint] --> B[Inspection<br/>component checklist]
  B --> C[Estimate<br/>versioned, customer approval]
  C --> D[Job Card<br/>tasks, engineer, bay,<br/>parts reserved from stock]
  D --> E[Quality Control<br/>pass or rework]
  E --> F[GST Invoice<br/>UPI QR]
  F --> G[Payment<br/>or approved Pay Later]
  G --> H[Gate Pass<br/>QR or one-time code at the gate]
```

| Control | What it prevents |
| --- | --- |
| Versioned estimates with recorded approval; extra work needs a new approved version | Billing disputes |
| Parts reserved on the job card and issued through one stock ledger | Stock loss and phantom stock |
| Quality check with pass/fail checklist before delivery | Comebacks and rework at the customer's cost |
| Invoice drafted from the job card; issued invoices can't be edited (void and reissue only); gap-free numbers | GST errors and tampering |
| Vehicle released only when paid, or when a manager or accountant allows Pay Later; gate pass verified by QR or code | Vehicles leaving unpaid |
| Return-without-repair tracking with reasons and follow-up | Lost customers |
| Roles with rights per module and branch; activity log of every change | Staff misuse |

Around the visit, the product covers customers and vehicles (with a QR sticker that shows the car's service history), parts catalogue, suppliers and purchase orders, outstanding dues by age, staff and roles, branches with bays, and an owner dashboard.

## 4. Why CarVolf is different

| Dimension | CarVolf's position | Evidence in the product |
| --- | --- | --- |
| Workflow depth | The whole visit with controls at each step, not just billing | Service journey from check-in to gate pass (document 04) |
| Built for India | GST engine (CGST/SGST/IGST by place of supply, HSN/SAC, payment memo), Indian financial year, UPI QR, Indian formats | Billing and money modules |
| Owner control | Gate pass, stock ledger, audit log, per-person permissions | Documents 03, 05 |
| Starts free | Free plan with limits, then two published paid tiers | Plan catalogue |
| Low cost to serve | CarVolf onboards a garage from a console wizard; shared master data (vehicles, services, parts categories) is maintained once for all garages | Platform console |
| No installation | Web app on counter PCs, tablets and phones | Responsive design (document 06) |

A competitor comparison has not been done. **[To supply]** 3–5 named competitors with pricing and coverage (BRD section 11 lists the fields to collect). No claim of being better than a named competitor should be made until then.

## 5. Market

| Item | Status |
| --- | --- |
| Geography | India; the product is India-specific by design |
| Customer | Car service and repair garages: independent, multi-brand, multi-branch |
| Market size (number of garages, software spend) | **[To supply from a cited source]** |
| Segment sizes and willingness to pay | **[To supply from research and pilot pricing tests]** |
| Adjacent segments not yet served | Two-wheeler garages, body shops, tyre and battery specialists, detailing studios **[Confirm in or out of scope]** |

### 5.1 Customer segments

| Segment | Profile | Plan fit | Product fit today |
| --- | --- | --- | --- |
| Small independent garage | Owner-operated, one location | Free or Professional | Strong |
| Medium workshop | One location, separate advisors, technicians, QC and stores | Professional | Strong |
| Multi-branch business | 2–5 locations | Business | Partial: branch reporting and stock transfer are on the roadmap |
| Chains and fleet operators | Many locations, integrations | Enterprise | Limited until integrations ship |

## 6. Business model

### 6.1 Subscription plans (current configuration)

| Plan | Monthly | Yearly (per month) | Branches | Staff | Vehicles a month |
| --- | --- | --- | --- | --- | --- |
| Free | ₹0 | ₹0 | 1 | 2 | 25 |
| Professional | ₹2,999 | ₹2,490 | 1 | 15 | 500 |
| Business | ₹4,999 | ₹4,150 | 5 | 50 | 2,500 |
| Enterprise | By contract | By contract | Unlimited | Unlimited | Unlimited |

Prices and limits are configuration in the platform console, set before any customer conversation. **[Confirm]** after pricing tests in the pilot.

### 6.2 Revenue streams

| Stream | Status |
| --- | --- |
| Subscriptions | Model built; collection is manual today (no payment gateway yet) |
| Add-ons | Supported in the data model and console; catalogue **[Confirm]** |
| Enterprise contracts | Plan exists; integrations on the roadmap |
| Messaging bundles (WhatsApp/SMS reminders and campaigns) | Roadmap (Year 1) |
| Payments (subscription billing; customer payment collection) | Roadmap (Years 1–2) |
| Partner revenue (parts, lubricants, insurance, financing) | Opportunity (section 10) |

### 6.3 How revenue scales (arithmetic, not a forecast)

Monthly recurring revenue = paying garages × average monthly price. For orientation only, using the configured list prices:

| Paying garages | All on Professional (₹2,999) | All on Business (₹4,999) |
| --- | --- | --- |
| 100 | ₹2,99,900 a month | ₹4,99,900 a month |
| 1,000 | ₹29,99,000 a month | ₹49,99,000 a month |

This table is arithmetic on list prices. It is **not** a forecast: it ignores the free tier, yearly discounts, churn and the plan mix. **[To supply]** a model with assumptions once pilot conversion and pricing data exist.

### 6.4 Unit economics to measure

| Metric | Definition | Data source |
| --- | --- | --- |
| Customer acquisition cost | Sales and marketing spend ÷ new paying garages | Finance **[To supply]** |
| Onboarding time | Days from garage creation to first job card | Product (available) |
| Activation | Garages with a job card in the first 14 days | Product (available) |
| Free-to-paid conversion | Free garages on a paid plan within 90 days | Product (available) |
| Monthly churn | Paid garages lost in a month | Product and finance |
| Cost to serve | Hosting + messaging + support per garage per month | Finance **[To supply]** |

## 7. Traction and status

| Milestone | Status |
| --- | --- |
| Release 1 product (service journey, billing, inventory, staff, branches, platform console) | **Built and deployed** at garage.carvolf.com |
| Engineering hardening (rate limits, security headers, error tracking, health checks, tenant-isolation tests, performance and accessibility passes) | **Done** |
| Documentation set (business, product, UX, technical, database) | Done (documents 01–10) |
| First pilot garage | **Next milestone** |
| Paying garages, monthly revenue, usage | **[To supply after the pilot]** |

Pilot success criteria (document 10, section 3): a garage runs every visit in CarVolf for a full month; GST totals match its accountant's check; stock matches a physical count; no vehicle leaves without a verified gate pass; the garage agrees to pay.

## 8. Technology

| Area | Summary |
| --- | --- |
| Platform | Multi-tenant web SaaS: Next.js 16 and React 19 on Vercel; PostgreSQL on Neon; Better Auth for sign-in |
| Data integrity | Money in exact paise, gap-free document numbers, issued invoices locked, stock only through a ledger, every change audited |
| Security | Tenant isolation enforced on every query and tested; rate limits; strict security headers; no third-party scripts in the app |
| Reliability | Point-in-time database restore, daily backup scripts, restore drill, health checks, error tracking |
| Scale headroom | Tested on a 3.25-million-row dataset; list pages stay fast at large-garage volumes |
| Honest gaps | Production data is hosted in Singapore (since 8 Dec 2026), with a move to India planned (no data-residency claim should be made until it is done); no staging environment yet; email and WhatsApp sending not yet connected |

Details: document 07 (architecture) and document 08 (database).

## 9. Go-to-market (proposed)

| Stage | Approach | Goal |
| --- | --- | --- |
| Pilot | 1–3 garages in one city, hands-on onboarding | Prove the exit criteria; capture a case study and pricing feedback |
| City cluster | Direct sales and referrals in the pilot city; free plan as the entry point | Repeatable onboarding in under a day |
| Channels | Partners who already visit garages: parts distributors, lubricant brands, accountants serving garages | Lower acquisition cost |
| Expansion | Additional cities, then multi-branch businesses and chains | Higher revenue per account |

**[Confirm]** pilot city and sales capacity.

## 10. Partnership opportunities

All partnership models below are **proposals** for discussion; none is signed or built.

| Partner type | Value to the partner | Value to garages | Integration point in CarVolf |
| --- | --- | --- | --- |
| Parts distributors | Orders arrive digitally; demand visibility from garages' purchase orders | Faster ordering, fewer errors | Purchase orders and supplier catalogue (send PO to supplier, catalogue import) |
| Lubricant and parts brands | Reach into independent garages; sell-through data with consent | Promotions, training, loyalty | Parts catalogue, campaigns |
| Insurers and surveyors | Digital inspection reports and estimates for claims | Faster claim approvals | Inspections (insurance survey type), estimates |
| Payment and fintech partners | Payment volume; credit products underwritten on invoice and collection data with the garage's consent | Online collection, working capital | Invoices, payments, outstanding ageing |
| Messaging providers (WhatsApp BSP, SMS) | Message volume | Reminders, approvals, receipts | Notifications outbox (roadmap) |
| Accounting firms and software | Clean GST data from clients | Less manual bookkeeping | GST exports (roadmap) |
| Fleet operators | One system across the garages they use | Service history across vendors | Enterprise integrations (roadmap) |
| OEM-independent networks and franchise groups | Standardised operations across members | Shared tools at lower cost | Multi-garage organisation layer (proposed), white label |

Partner data sharing always requires the garage's consent and, for customer data, the car owner's consent under the DPDP Act. The product's consent model is on the roadmap (document 08, DB-111).

## 11. Roadmap summary

| Horizon | Focus |
| --- | --- |
| Next 3 months | Pilot readiness: move data to India, staging, email delivery, backups proven, admin 2FA; run the pilot |
| Year 1 | Grow: WhatsApp/SMS reminders, appointments, pick and drop, reports and GST exports, multi-branch, subscription payments, memberships and campaigns |
| Year 2 | Scale: payments and partner integrations, mobile experience, credit notes, expense tracking, profit view |
| Year 3 | Differentiate: workshop monitor, AI-assisted estimates and maintenance predictions, car owner booking |
| Years 4–5 | Expand: new segments (two-wheelers, body shops, EV specialists), enterprise and white label, data and financial services with consent, markets beyond India **[Confirm]** |

Full roadmap: document 10.

## 12. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Garages slow to move from paper | Optional workflow steps; printable documents that match paper; hands-on pilot support |
| Pricing not yet validated | Price tests during the pilot; free tier for entry |
| No traction data yet | Pilot designed around measurable exit criteria |
| Manual subscription collection | Payment gateway in Year 1 |
| Data residency expectations | Move production to India before any residency claim (in the next 3 months) |
| Competitors and incumbents | Competitive research before sales launch; focus on the controls that save owners money |
| Small team | Self-service onboarding and shared master data keep cost to serve low |

## 13. Team **[To supply]**

| Role | Name | Background |
| --- | --- | --- |
| Founder / CEO | | |
| Product and engineering | | |
| Sales and partnerships | | |
| Advisors | | |

## 14. The ask **[To supply]**

| For investors | |
| --- | --- |
| Amount and instrument | |
| Use of funds | Suggested categories: pilot and city launch (sales and onboarding), product (Release 2 and mobile experience), infrastructure and compliance (India hosting, security), working capital |
| Milestones the round funds | Suggested: pilot complete, first city cluster live, paying garages and revenue targets **[To supply]** |

| For partners | |
| --- | --- |
| What we ask | A pilot integration or co-marketing in the first city; access to catalogues or APIs where relevant |
| What we offer | Distribution to garages on CarVolf; integration built and maintained by CarVolf; shared reporting with consent |

## 15. Contact **[To supply]**

Name, email, phone and website for investor and partner enquiries.

---

### Appendix: document set available on request

| # | Document |
| --- | --- |
| 01 | Business Overview (BRD) |
| 02 | Product Requirements (PRD) |
| 03 | User Roles and Permissions |
| 04 | Business Workflows and Rules |
| 05 | Functional Specification |
| 06 | UI/UX Specification |
| 07 | Technical Architecture |
| 08 | Database Design |
| 10 | MVP Status and Roadmap |
