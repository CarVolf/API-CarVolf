# CarVolf: Social Media Marketing Plan

| | |
| --- | --- |
| Document | 14 · Social Media Marketing Plan |
| Version | 1.0 (draft for review) |
| Date | 7 Dec 2026 |
| Status | Draft. Handles, budgets, tools and targets are marked **[Confirm]** |
| Builds on | [11 · Business Document](11-business-plan.md) (positioning, segments, go-to-market), [12 · Five-Year Roadmap](12-five-year-roadmap.md) (what launches when), [13 · Brand and Marketing Guide](13-brand-and-marketing-guide.md) (logo, colour, type, art direction, AI prompts) |

### What this document covers

How CarVolf presents itself on social media from the pilot through Year 2: who we talk to, on which channels, what we say, how it looks, what we post each week, and how we measure it. It does not invent follower counts, results or testimonials. Every claim a post makes must be true of the product on the day it is posted.

---

## 1. Goals

Social media supports the go-to-market in document 11. It is a lead source for garages, a trust signal for partners and investors, and a support channel for customers.

| Phase | Period | Social media goal | Measured by |
| --- | --- | --- | --- |
| Pre-launch | Dec 2026 – Feb 2027 (pilot) | Claim handles; build a small, real audience of garage owners in the pilot city; document the pilot with permission | Followers in target city; WhatsApp enquiries |
| Launch | Mar – May 2027 | Generate demo requests and Free plan sign-ups in the first city | Demo requests; garages created; cost per lead |
| Grow | Jun – Nov 2027 | Feature launches (WhatsApp reminders, Android app, reports); referrals from existing garages | Sign-ups by channel; activation; referral share |
| Scale | 2028 | Repeatable city playbook; partner co-marketing; recruitment | Leads per city; cost per paying garage by channel |

Targets for each measure **[Confirm]**, set against the milestones in document 12, section 8.

## 2. Audiences

| Audience | Who they are | What they care about | Where they are |
| --- | --- | --- | --- |
| Garage owners (primary) | Owner-operators and multi-branch owners of independent car garages | Vehicles leaving unpaid, stock loss, GST correctness, knowing what is happening in the workshop | WhatsApp, YouTube, Facebook groups, Instagram |
| Managers and service advisors | Run the front desk and the workshop day to day | Faster check-in and estimates, fewer billing disputes | WhatsApp, Instagram, YouTube |
| Technicians | Work in the bays | Clear job cards, a phone app that is quick with greasy hands | Instagram Reels, YouTube Shorts |
| Channel partners | Parts distributors, lubricant brands, accountants serving garages | Digital orders, reach into garages, demand visibility | LinkedIn, WhatsApp |
| Investors and hires | Funds, angels, engineers, sales people | Traction, team, product quality | LinkedIn |
| Car owners (from Year 3) | Customers of our garages | Service history, transparent estimates, booking | Instagram, Google; not a target until owner booking ships |

## 3. Brand on social

### 3.1 Identity

[13 · Brand and Marketing Guide](13-brand-and-marketing-guide.md) is the reference for how CarVolf looks outside the app. Where this plan and the guide differ, the guide decides. The summary below is for social posts.

| Element | Rule |
| --- | --- |
| Name | **CarVolf** for the company. Product name in posts: **CarVolf Garage** until decision D-2 in document 11 settles CarVolf BOS vs CarVolf Garage **[Confirm]** |
| Logo | Use the files in `public/brand` only: `carvolf-logo.svg` on light backgrounds, `carvolf-logo-white.svg` on the matte-black. Never recolour, redraw, stretch, crop or place on a busy photo. Minimum width 112px; clear space at least the height of the "GARAGE" line |
| Profile picture | The app icon (`src/app/icon.png`) on a plain background, so it reads at 40px |
| Primary colour | CarVolf blue `#1C70D4`: 10–20% of a layout (one shape, one line, or the call to action) |
| Base colours | White `#FFFFFF` or studio grey `#F6F8F9`; for dark layouts matte black `#202020`; text `#09090B`; secondary text `#71717A` |
| Red | Flag red `#FF1619` under 5% of a layout: a short underline, a divider. Never large areas, whole headlines, or red on blue |
| Type | SJ Pro: Bold or SemiBold for headlines, Regular for body (fallback Inter). No more than two sizes per graphic **[Confirm SJ Pro licence for marketing use]** |
| Corners and lines | 16px corners on cards and frames; thin 1px lines. No pill shapes, no heavy shadows |

### 3.2 Imagery

| Use | Avoid |
| --- | --- |
| Real garages, real bays, real people (with written consent) | Stock photos of smiling people in clean overalls |
| Product screenshots from the demo garage CVG001 with realistic Indian data: "MH 12 AB 3456", "Maruti Swift VXi", "Brake pads, front" | Screenshots containing any real customer's name, phone number or registration number |
| A phone or tablet in a workshop hand, showing one screen | Floating 3D device mock-ups, laptop-on-a-beach scenes |
| Flat neutral backgrounds with one blue accent | Gradients, glow, glassmorphism, blurred blobs, neon |
| Short screen recordings of a real flow (check-in to gate pass) | Animated effects that the product does not have |

### 3.3 Templates to build

| Template | Size | Layout |
| --- | --- | --- |
| Instagram and Facebook post | 1080 × 1350 | Matte-black top band with the white logo; headline; one screenshot or photo; blue accent on one word or number |
| Carousel (how-to) | 1080 × 1350, 5–8 slides | Slide 1 problem; slides 2–6 one step each with a screenshot; last slide call to action and logo |
| Reel, Short, WhatsApp Status | 1080 × 1920 | Logo top-left in the safe area; captions burnt in (most watch muted); 15–45 seconds |
| YouTube video | 1920 × 1080; thumbnail 1280 × 720 | Thumbnail: one face or one screen, four words or fewer, logo bottom-right |
| LinkedIn post and article | 1200 × 627 (link), 1080 × 1350 (image) | White background, dark logo, chart or screenshot, blue accent |
| Cover banners | Per platform | Matte-black field, white logo left, one line: "Run your garage from check-in to gate pass" |

Templates live in one shared design file owned by the content lead **[Confirm tool: Figma or Canva]**.

## 4. Voice and messages

### 4.1 Voice

Plain, specific and calm, like a good service manager talking to another garage owner. Use the garage's own words: job card, bay, estimate, gate pass, GST invoice, Pay Later, odometer.

| Do | Don't |
| --- | --- |
| Lead with the owner's problem or a fact: "A car left your garage unpaid last month. Here is how to stop it" | Filler: "Welcome to the future of garage management" |
| Show the exact screen that solves it | Hype words: revolutionary, seamless, powerful, next-gen, game-changer |
| Give exact numbers that are true: "₹2,999 a month, Free plan for small garages" | Invented numbers: "Garages save 30%", "1,000+ garages trust us" |
| One call to action per post | Three links and a hashtag wall |
| Write in Hindi or the city's language where the audience is **[Confirm languages]** | Machine-translated copy nobody has read |

House style: no emoji and no exclamation marks in brand posts, matching the product, the documents and the Brand and Marketing Guide. **[Confirm]** whether the social team may use a small, fixed set of emoji on Instagram and WhatsApp only.

### 4.2 Positioning line

**CarVolf Garage runs your garage from check-in to gate pass.** One Job ID follows every car through inspection, estimate, job card, quality check, GST invoice, payment and a verified gate pass.

### 4.3 Key messages

Each message is true of Release 1 today. The proof is a screen we can show.

| Owner problem | Message | Proof to show |
| --- | --- | --- |
| Cars leave unpaid | No car leaves without payment or an approved Pay Later, and the gate checks the pass by QR or code | Ready to Deliver and gate verification |
| Billing disputes | Every estimate is versioned and the customer's approval is recorded before work starts | Estimate versions and approval |
| Stock goes missing | Parts are reserved on the job card and issued through one stock ledger | Job card parts and stock movements |
| GST mistakes | GST invoices with CGST/SGST/IGST by place of supply, HSN/SAC and UPI QR, drafted from the job card | Invoice print view |
| No view of the workshop | The dashboard shows active jobs, workshop status, dues and engineer performance | Overview dashboard |
| Comebacks | A quality check before delivery, with rework when it fails | QC checklist |
| Lost customers | Cars that leave without repair are tracked with a reason and a follow-up | Return Without Repair list |
| Price | A Free plan for small garages; paid plans from ₹2,999 a month | Plans page **[Confirm prices before publishing]** |

### 4.4 Claims we must not make yet

| Claim | Why not | When it becomes true |
| --- | --- | --- |
| "Your data stays in India" | Production runs in US East until the move to Mumbai | After roadmap item P-1 |
| "Send WhatsApp reminders to customers" | Messaging is Planned for Release 2 | Year 1 launch |
| "Collect payments online" | Payments are recorded, not collected, today | Year 2 |
| "Download our app" | The Android app is in development | Play Store release, Year 1 |
| "Better than [competitor]" | No competitor research yet | Never by name without verified, current facts |
| Any customer count, saving or rating | No data yet | After the pilot, with the numbers and the garage's permission |

## 5. Channels

| Channel | Role | Audience | Formats | Frequency |
| --- | --- | --- | --- | --- |
| WhatsApp Business (number, catalogue, Channel, Status) | Main conversion and support channel; every ad and post points here | Owners, managers, partners | Product catalogue with plans, quick replies, a broadcast Channel, Status updates | Channel 3 a week; replies within business hours |
| Instagram | Show the product in real garages | Owners, advisors, technicians | Reels, carousels, Stories | 4 posts and daily Stories a week |
| YouTube | Demos and tutorials owners can watch before buying, and that customers use after | Owners, staff, existing customers | Full demos (5–10 min), how-to videos (2–4 min), Shorts | 1 video and 3 Shorts a week |
| Facebook | Reach older owners and local garage groups; paid ads by city | Owners | Posts shared from Instagram, group participation, ads | 3 posts a week; groups daily |
| LinkedIn | Credibility with partners, investors and hires | Partners, investors, candidates | Company updates, founder posts, build notes, job posts | 2–3 posts a week |
| Google Business Profile | Found when an owner searches the company | Owners | Profile, posts, reviews | Weekly post |
| X (Twitter) | Optional; not a priority for garage owners | Tech and startup audience | Product and build updates | Only if capacity allows **[Confirm]** |

Handles: claim **@carvolf** (or the closest available) on every channel now, including ones we will not use yet **[Confirm availability]**.

## 6. Content pillars

| Pillar | Share | What it covers | Example |
| --- | --- | --- | --- |
| Owner problems, solved | 30% | One leak (unpaid cars, missing parts, disputes) and the control that closes it | Reel: a car at the gate, the guard scans the pass, it is unpaid, the gate stays shut |
| Product in 60 seconds | 25% | One screen or flow, recorded on the demo garage | Carousel: check-in in five steps |
| Garage business know-how | 20% | Practical help that is useful without CarVolf: GST on parts vs labour, reading dues by age, stock counts | Carousel: "CGST, SGST or IGST? How place of supply decides" |
| From the workshop | 15% | Pilot garages, their teams, training days (with consent) | Photo story: first week at a pilot garage |
| Building CarVolf | 10% | Team, releases, hiring, security and reliability work | LinkedIn: why issued invoices can never be edited, only voided and reissued |

## 7. Campaign plan

### 7.1 Pre-launch · Dec 2026 – Feb 2027

| Week | Action |
| --- | --- |
| 1–2 | Claim handles; set up WhatsApp Business with plans in the catalogue; build templates; record the demo-garage screen library |
| 3–4 | Publish the "Problems, solved" series (8 posts); a 6-minute YouTube product tour; LinkedIn announcement of the pilot |
| 5–12 | Weekly pilot diary (with the garage's written consent); join 10 local garage owner groups and answer questions without selling **[Confirm city]** |

### 7.2 Launch in the first city · Mar – May 2027

| Item | Detail |
| --- | --- |
| Message | "Run your garage from check-in to gate pass. Free for small garages." |
| Hero content | Pilot case study video (only with the garage's permission and real, checked numbers); 30-second launch Reel |
| Paid | Meta click-to-WhatsApp ads, geo-targeted to the city, audience: business owners in automotive repair; YouTube in-feed for the product tour **[Confirm budget]** |
| Offer | Free plan, plus on-site onboarding for the first garages **[Confirm offer]** |
| Offline tie-in | QR code to WhatsApp on leaflets for partner distributors' delivery runs |

### 7.3 Year 1 feature launches · Jun – Nov 2027

Each Release 2 launch gets the same kit: a 30-second Reel, a carousel, a YouTube how-to, a WhatsApp Channel post and a LinkedIn update. Order follows the roadmap: subscription payments, WhatsApp reminders, reports and GST exports, appointments, Android app, multi-branch.

### 7.4 Referral and partners

| Programme | Mechanic |
| --- | --- |
| Garage referral | Shareable WhatsApp message and link; reward **[Confirm: free month or discount]** |
| Partner co-marketing | Joint posts with distributors and lubricant brands; partner logo beside ours, never merged |

## 8. Sample four-week calendar (pre-launch)

| Week | Mon | Wed | Fri | Weekend |
| --- | --- | --- | --- | --- |
| 1 | IG/FB carousel: The car that left without paying | YouTube: CarVolf Garage in 6 minutes | LinkedIn: Why we built CarVolf | IG Story poll: Paper job cards or software? |
| 2 | IG Reel: Gate pass check in 20 seconds | YouTube Short: Versioned estimates | IG/FB carousel: GST on parts vs labour | WhatsApp Channel: Weekly tip |
| 3 | IG/FB carousel: Where your parts go | YouTube how-to: Your first job card | LinkedIn: Building tenant isolation for garage data | IG Story: Behind the scenes |
| 4 | IG Reel: The owner's dashboard | YouTube Short: Dues by age | IG/FB carousel: Five checks before handing over a car | WhatsApp Channel: Plans and Free plan |

## 9. Sample posts

Ready to adapt. Swap screenshots for the demo garage's current screens before posting.

**Instagram carousel, "Problems, solved"**

| Slide | Copy |
| --- | --- |
| 1 | A car left your garage last month without paying. |
| 2 | In CarVolf Garage, every car gets a gate pass before it leaves. |
| 3 | The pass is issued only when the invoice is paid, or a manager approves Pay Later. |
| 4 | At the gate, your staff scan the QR or enter the code. No pass, no exit. |
| 5 | Run your garage from check-in to gate pass. Message us on WhatsApp for a demo. |

Caption: Unpaid cars are the most expensive mistake in a garage. CarVolf Garage closes it with a verified gate pass. Free plan for small garages. Demo on WhatsApp: link in bio.

**LinkedIn, building CarVolf**

In a garage, an invoice is a legal document. So in CarVolf Garage, once an invoice is issued it can never be edited. If something is wrong, it is voided and reissued, and both stay in the audit log. Invoice numbers come from a gap-free series per financial year. It is a small rule that saves an owner a hard conversation with their accountant.

**WhatsApp Channel, weekly tip**

Tip for this week: check your dues by age every Monday. Anything over 60 days needs a call today, not next month. In CarVolf Garage, Outstanding shows every customer's dues grouped by 0–30, 31–60, 61–90 and 90+ days.

**YouTube title and description**

Title: CarVolf Garage: check-in to gate pass in 6 minutes. Description: A full visit in CarVolf Garage on a demo garage: check-in, inspection, estimate approval, job card with parts, quality check, GST invoice with UPI QR, payment and gate pass. Plans start free. Demo on WhatsApp: **[Confirm number]**.

## 10. Community management

| Situation | Response |
| --- | --- |
| Enquiry in comments or DM | Reply within 2 business hours; move to WhatsApp for a demo |
| Existing customer with a problem | Acknowledge publicly, solve privately through support; never ask for passwords |
| Complaint | Reply once, calmly, with facts; offer a call; escalate to the founder if unresolved in a day |
| Feature request | Thank, log it in the product backlog, tell them if and when it is on the roadmap |
| Competitor mention | Do not reply about the competitor; talk only about what CarVolf does |
| Spam or abuse | Hide or delete; do not engage |

Business hours, escalation contacts and the support number **[Confirm]**.

## 11. Compliance and consent

| Rule | Detail |
| --- | --- |
| People and garages | Written consent before showing a garage, its staff or its owner; keep the form |
| Car owners' data | Blur number plates, faces and names of car owners unless they consent in writing (DPDP Act) |
| Screenshots | Demo garage data only; never production data |
| Testimonials and numbers | Real, checked and approved by the garage in writing; no paid reviews |
| Influencers and partners | Paid or gifted content labelled as an ad, following ASCI influencer guidelines |
| Prices | Match the plan catalogue in the console on the day of posting |
| Music and fonts | Licensed only: platform libraries or owned tracks; SJ Pro only once its licence for marketing is confirmed |

## 12. Measurement

| Level | Metric | Source |
| --- | --- | --- |
| Reach | Impressions and reach in the target city | Platform analytics |
| Engagement | Saves, shares, comments per post; video watch time | Platform analytics |
| Leads | WhatsApp conversations started; demo requests | WhatsApp Business, ads manager |
| Conversion | Garages created and activated (a job card in 14 days) by channel | CarVolf console, UTM tags |
| Cost | Cost per lead and per paying garage by channel | Ads manager and finance |

Every link carries UTM tags: `utm_source` (instagram, youtube, facebook, linkedin, whatsapp), `utm_medium` (social, paid, referral), `utm_campaign` (prelaunch-2026, launch-city1-2027, feature-name). Review weekly in a one-page report; monthly, move effort to the channels that bring activated garages, not likes.

## 13. Team and workflow

| Role | Responsibility | Who |
| --- | --- | --- |
| Content lead | Calendar, copy, publishing, reporting | **[Confirm]** |
| Designer and video editor | Templates, carousels, Reels, thumbnails | **[Confirm]** (freelance in pre-launch) |
| Product reviewer | Checks every product claim and screenshot against the live product | Product owner |
| Approver | Final sign-off on paid campaigns, case studies and anything about money or data | Founder |
| Community | Replies and escalation | Content lead with support |

Workflow: plan the month by the 25th of the previous month; draft and design by Wednesday for the next week; product review checks claims against section 4.4; approve; schedule **[Confirm tool]**; report on Monday.

## 14. Budget

| Item | Pre-launch | Launch (3 months) | Year 1 rest |
| --- | --- | --- | --- |
| Design and video (freelance or hire) | **[Confirm]** | **[Confirm]** | **[Confirm]** |
| Paid social (Meta, YouTube) | Nil (organic only) | **[Confirm]** | **[Confirm]** |
| Tools (design, scheduling, WhatsApp Business API) | **[Confirm]** | **[Confirm]** | **[Confirm]** |
| Shoots at garages (travel, consent, equipment) | **[Confirm]** | **[Confirm]** | **[Confirm]** |

## 15. Decisions needed

| # | Decision | Needed by |
| --- | --- | --- |
| S-1 | Handles and the WhatsApp Business number | Dec 2026 |
| S-2 | Product name in posts (CarVolf Garage or CarVolf BOS) | Dec 2026 |
| S-3 | Languages for content in the first city | Dec 2026 |
| S-4 | Emoji policy on Instagram and WhatsApp | Dec 2026 |
| S-5 | Content lead and designer | Dec 2026 |
| S-6 | Launch offer and referral reward | Feb 2027 |
| S-7 | Paid social budget and targets per section 1 | Feb 2027 |
