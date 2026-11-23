# CarVolf BOS: UI/UX Design Specification

| | |
| --- | --- |
| Document | 06 · UI/UX Design Specification |
| Product | CarVolf BOS, built and deployed as **CarVolf Garage** |
| Version | 1.0 (draft for review) |
| Date | 23 Nov 2026 |
| Companions | [05 · Functional Specification](05-functional-specification.md), [03 · User Roles and Permissions](../01-business/03-user-roles-permissions.md), [Design system](../design/design-system.md), [UI audit](../design/ui-audit.md) |
| Source of truth | Tokens: `src/styles/colors.css`, `src/app/globals.css`. Component styles: `src/styles/ghost-ui-style.css`. Components: `src/components/ui`, `src/components/layout`, `src/components/data-table`, `src/components/forms`, `src/components/carvolf`. Navigation: `src/config/navigation.ts`. Status tones: `src/config/status.ts`. Formatting: `src/lib/format.ts` |
| Method | Code read; app inspected in the browser on 23 Nov 2026 at 1440 × 900 (desktop), 768 × 1024 (tablet) and 375 × 812 (phone) as Garage Admin on the demo garage; measurements taken from the rendered page |

### Conventions

| Label | Meaning |
| --- | --- |
| **Current** | What the application does today. This is the specification to follow |
| **Gap** | Where a screen differs from the design system's own rule, or a screen or state is missing |
| **UXR-nn** | A recommendation. All are collected in section 30 with priority. None introduces a new design system; each uses existing tokens and components |

This document describes the existing CarVolf UI. It does not redesign it. Where the brief and the implementation differ, the implementation wins and the difference is stated (for example the interface typeface, section 11).

---

## 1. Design philosophy

CarVolf Garage is a working tool at a service counter, in a workshop bay and at the gate. The visual language is **CarVolf identity on Ghost-UI foundations**: Radix components on Tailwind v4, themed with Ghost-UI tokens, with three CarVolf choices on top.

1. **Matte-black sidebar with the white CarVolf wordmark**, beside a light page surface with 20px corners. This is the automotive signature of the product: the dark frame reads like a dashboard bezel around the work.
2. **One brand blue, `#1C70D4`**, for the primary action, the current selection and links only. Everything else is grey.
3. **Precise geometry:** 0.6px hairline strokes, 16px corners on cards, sheets and dialogs, 6px on every control inside them, no pill shapes.

"Premium automotive" is expressed through restraint and precision, not decoration: exact figures in tabular numerals, registration numbers and Job IDs in a monospaced face, quiet surfaces, crisp hairlines and one accent colour. Gradients, glass effects, glow and illustration are excluded by the design rules (`npm run check:design` fails pill shapes and thick strokes).

## 2. User experience principles

| # | Principle | How it shows in the product |
| --- | --- | --- |
| P1 | **Data first** | Pages are tables, forms and lists. A card holds one object. No hero sections inside the app |
| P2 | **Blue for one thing** | One filled blue button per screen or section; all other actions are outline or ghost |
| P3 | **State never by colour alone** | Every status tag has a text label; icons carry `aria-label` |
| P4 | **The server decides** | Buttons a person can't use are not shown; every action is re-checked on the server (document 03) |
| P5 | **Garage vocabulary** | Job ID, job card, bay, estimate, gate pass, RWR, odometer, GSTIN, HSN/SAC |
| P6 | **Exact numbers** | ₹1,23,456.00 in tables and documents; stat cards drop zero paise (₹2,82,510); 42,310 km; 12 Jan 2027 |
| P7 | **Same pattern everywhere** | Every list: top bar → primary tabs with buttons → stat cards → filters row (search far right) → table |
| P8 | **Never lose work** | Long forms warn before discarding; destructive actions confirm and name the object |
| P9 | **Fit the device the job happens on** | Desk work at 1280+, technician and gate work on a 768px tablet with 48px targets, owner checks on a 375px phone |
| P10 | **Motion is feedback** | 120–200ms transitions on state change only; nothing animates for decoration; everything respects reduced motion |

## 3. Information architecture

The product is organised by **module** (`src/config/modules.ts`), grouped into five sidebar groups. A person sees only the modules their plan includes and their role allows (document 03, section 4.1).

```mermaid
flowchart TD
  G[Garage app] --> OP[Operations]
  G --> SO[Service Operations]
  G --> FI[Finance]
  G --> IR[Inventory & Records]
  G --> GA[Garage]
  OP --> D[Dashboard<br/>Overview, Engineer Performance]
  OP --> VC[Vehicles & Customers]
  SO --> JC[Job Cards<br/>Check-In, Inspections, Job Cards,<br/>QC, Payments, Ready to Deliver,<br/>Completed Jobs]
  SO --> ES[Estimates]
  SO --> RW[RWR]
  FI --> PI[Payments & Invoices<br/>Invoices, Payments, Outstandings]
  FI --> PO[Purchase Orders<br/>Purchase Orders, Part In]
  IR --> IN[Inventory<br/>Parts Catalogue, Suppliers]
  GA --> SM[Staff Management<br/>Staff Directory, Roles & Permissions]
  GA --> BR[Branches]
  GA --> ST[Settings<br/>Settings, Garage Profile, Subscription]
```

Three levels exist below the sidebar:

| Level | Example | Navigation |
| --- | --- | --- |
| Section | Job Cards | Sidebar item |
| Screen (tab of a section) | Ready to Deliver | Primary tabs (`PageTabs`) |
| Record | JC-0064 | Row click from a list; Back button on the record |
| Record view | Job card → Print | Button on the record; print pages open full-screen without the shell |

The platform console (`/admin`) is a separate tree for CarVolf staff with its own sidebar (Garages, Pending Approvals, Plans, Garage Features, Masters, Admin Users, Branding).

## 4. Navigation architecture

| Element | Where | Behaviour | Status |
| --- | --- | --- | --- |
| Sidebar | Left, 256px, all pages of the shell | Grouped items; the active section has a blue fill; clicking a section opens its first tab | Current |
| Garage and branch | Desktop ≥ 1024px: top bar left of the profile ("CarVolf Demo Garage / Main Branch · Jaipur"), a menu when there are two or more branches. Below 1024px: under the logo in the sidebar or drawer | Switching branch reloads the page scoped to that branch | Current |
| Profile menu | Top bar right: initials, name and role (initials only below 768px) | My Profile, Sign Out | Current |
| Notifications bell | Sidebar header; phone: dark top bar | Popover with Activity and Alerts tabs | Current |
| Primary tabs | Under the top bar, joined to it (`PageTabs`) | Underline tabs; the first is the default; buttons sit right on the same 56px line | Current |
| Secondary tabs | Above the table, left of the filters | Segmented track with counts ("In Progress 10") | Current |
| Back button | Record pages, left of the title | Returns to the list | Current |
| Skip link | First focusable element | "Skip to Content" | Current |
| Breadcrumbs | — | Not used; the sidebar and Back cover depth 3 | Current (by design) |
| Garage switcher | — | No way to switch between two garages a person belongs to | **Gap** (UXR-01; document 03, PERM-039) |
| Command search | — | No global search across customers, vehicles and Job IDs | **Gap** (UXR-02) |

Navigation never moves the sidebar; page changes cross-fade through React `<ViewTransition>` (old page fades out over 120ms, new one fades in rising 6px).

## 5. Application layout

```
┌──────────────┬─────────────────────────────────────────────────────────────┐
│  SIDEBAR     │ ┌─ page surface (#F6F8F9, 20px corners, inset 8px) ────────┐ │
│  #363636     │ │ TOP BAR (white)  Title 24/600   ·   Garage/Branch | Profile│ │
│  256px       │ │ description, one line, cut with …                        │ │
│              │ ├──────────────────────────────────────────────────────────┤ │
│  Logo        │ │ PRIMARY TABS (56px)  Tab · Tab · Tab        [Export] [+ Primary] │
│  Garage      │ ├──────────────────────────────────────────────────────────┤ │
│  Branch      │ │ STAT CARDS  [ ][ ][ ][ ]                (16px gaps)       │ │
│              │ │ FILTERS ROW [Secondary tabs]  [Filter][Filter][Search 320]│ │
│  OPERATIONS  │ │ ┌ TABLE CARD (white, 16px corners) ─────────────────────┐ │ │
│  Dashboard   │ │ │ header 46px · rows · pagination                       │ │ │
│  …           │ │ └───────────────────────────────────────────────────────┘ │ │
│  [bell]      │ └──────────────────────────────────────────────────────────┘ │
└──────────────┴─────────────────────────────────────────────────────────────┘
```

| Measure | Value (measured) |
| --- | --- |
| Sidebar | 256px, full height, `#363636` (dark theme `#1A1A1A`) |
| Page surface | `#F6F8F9`, 20px corners, 8px inset from the window |
| Top bar | White, edge to edge, hairline under it; title 24px semibold |
| Primary tab line | 56px, joined to the top bar with no gap |
| Section gap | 16px between top bar, tabs, stat cards, filters and content |
| Content padding | 16px layout margin; 20px inside cards and table cells |
| Forms | Max 720px wide |
| Detail pages | Main column + 320px side panel from 1024px |
| Tables | Full width |

## 6. Sidebar structure

Groups and items for a Garage Admin on a Release 1 plan (measured on the demo garage). Items a person can't see are not rendered; a group with no items is hidden.

| Group label | Item | Opens | Tabs inside |
| --- | --- | --- | --- |
| Operations | Dashboard | `/overview` | Overview, Engineer Performance |
| | Vehicles & Customers | `/vehicles` | Customers |
| Service Operations | Job Cards | first enabled of Check-In, Inspections, Job Cards | Check-In, Inspections, Job Cards, QC, Payments, Ready to Deliver, Completed Jobs (only those enabled) |
| | Estimates | `/estimates` | Estimates |
| | RWR | `/rwr` | RWR |
| Finance | Payments & Invoices | `/invoices` | Invoices, Payments, Outstandings |
| | Purchase Orders | `/inventory/purchase-orders` | Purchase Orders, Part In |
| Inventory & Records | Inventory | `/inventory/parts` | Parts Catalogue, Suppliers |
| | Reports | — | Release 2 |
| Customers | Customer Engagement | — | Release 2 (Campaigns, Feedback, Membership) |
| Garage | Staff Management | `/staff` | Staff Directory, Roles & Permissions |
| | Branches | `/branches` | — |
| | AI & Automation | — | Release 3 |
| | Settings | `/settings` | Settings, Garage Profile, Subscription |

| Sidebar token | Value | Contrast on `#363636` |
| --- | --- | --- |
| Item text | `#C3CBD6` | 7.4:1 |
| Hover text / user name | `#F6F8F9` | 11.3:1 |
| Section label | `#A6B3C2`, 12px medium, upper case | 5.7:1 |
| Icon | `#8D9EB2`, 18px Lucide, stroke 1.5 | 4.4:1 |
| Hover fill | `#424242` | |
| Active | `#1C70D4` fill, white text and icon | 4.9:1 |
| Focus | White outline (blue on matte is 2.5:1) | 12.1:1 |

**Gap:** the sidebar item is "Dashboard" but the page title is "Overview" (UXR-03).

## 7. Page hierarchy

Every screen is one of six page types. The order of blocks on a page is fixed.

| Type | Order of blocks | Examples |
| --- | --- | --- |
| **List** | Top bar → `PageTabs` (with Export CSV and the primary button) → stat cards → filters row (secondary tabs left; filters, then search far right) → table card → pagination | Job Cards, Invoices, Parts Catalogue |
| **Record** | Top bar with Back, code as title and status → actions row → summary strip (progress or stats) → `PageTabs` for record views (`?tab=`) → cards in a main + 320px side grid | Job card JC-0064, Vehicle, Customer, Invoice |
| **Form page** | Top bar → form sections (max 720px) → sticky or bottom actions: Cancel (ghost), secondary (outline), primary | Create Job Card, New Estimate, New Invoice, New PO, Add Customer & Vehicle |
| **Drawer form** | Right sheet over the list: title, fields, actions at the bottom | New Check-In, Customer, Vehicle, Part, Supplier, Staff, Record Part In, Branch |
| **Dashboard** | Top bar → `PageTabs` → quick operations and period → stat cards → charts → tables | Overview |
| **Print** | Full page without the shell; A4 layout; Print button | Invoice, Estimate, Job Card, Inspection, PO, RWR report, Gate Pass, Vehicle Sticker, Receipt |

## 8. Screen inventory

### 8.1 Garage app (65 routes)

| Area | Route | Screen | Type |
| --- | --- | --- | --- |
| Dashboard | `/overview` | Overview; `?tab=engineers` Engineer Performance | Dashboard |
| Vehicles & Customers | `/vehicles` | Vehicles & Customers (expandable rows) | List |
| | `/vehicles/new` | Add Customer & Vehicle | Form page |
| | `/vehicles/[id]` | Vehicle: Overview, Service History, Reminders, Documents & Photos, Notes | Record |
| | `/vehicles/[id]/sticker` | QR sticker | Print |
| | `/customers` | Redirects to `/vehicles` | — |
| | `/customers/[id]` | Customer: Overview, Vehicles, Service History, Invoices | Record |
| Check-In | `/check-in` | Check-In list and New Check-In drawer | List |
| Inspections | `/inspections`, `/inspections/[id]`, `/inspections/[id]/print` | List, checklist, report | List, Record, Print |
| Job Cards | `/job-sheets` | Job Cards | List |
| | `/job-sheets/new` | Create Job Card | Form page |
| | `/job-sheets/[id]`, `/job-sheets/[id]/print` | Job card, A4 job card | Record, Print |
| | `/job-sheets/payments` | Awaiting payment | List |
| QC | `/qc`, `/qc/history`, `/qc/[id]` | Queue, History, QC checklist | List, Record |
| Delivery | `/delivery`, `/delivery/[jobId]`, `/delivery/[jobId]/gate-pass`, `/delivery/gate` | Ready to Deliver, delivery steps, gate pass, gate view | List, Record, Print, Tablet |
| Completed | `/completed`, `/completed/[jobId]` | Completed Jobs, visit summary | List, Record |
| Estimates | `/estimates`, `/estimates/new`, `/estimates/[id]`, `/estimates/[id]/edit`, `/estimates/[id]/print` | List, builder, record, print | List, Form, Record, Print |
| RWR | `/rwr`, `/rwr/report` | Cases, printable report | List, Print |
| Invoices | `/invoices`, `/invoices/new`, `/invoices/[id]`, `/invoices/[id]/edit`, `/invoices/[id]/print` | List, counter sale, record, draft edit, print | List, Form, Record, Print |
| Payments | `/payments`, `/payments/outstanding`, `/payments/receipts/[id]` | Payments, Outstandings, receipt | List, Print |
| Inventory | `/inventory` (→ parts), `/inventory/parts`, `/inventory/parts/[id]`, `/inventory/part-in` | Parts Catalogue, part, Part In | List, Record |
| Purchase Orders | `/inventory/purchase-orders`, `/new`, `/[id]`, `/[id]/edit`, `/[id]/print` | List, builder, record, print | List, Form, Record, Print |
| Suppliers | `/inventory/suppliers`, `/inventory/suppliers/[id]` | List, supplier | List, Record |
| Staff | `/staff`, `/staff/[id]`, `/staff/roles`, `/staff/roles/[id]` | Directory, person, roles, role matrix | List, Record |
| Branches | `/branches`, `/branches/[id]` | Branch cards, branch: Overview, Bays, Hours, Facilities | List, Record |
| Settings | `/settings`, `/garage`, `/subscription` | Settings tabs, Garage Profile, Subscription | Form, Record |
| Account | `/profile` | My Profile | Record |

### 8.2 Outside the shell

| Route | Screen |
| --- | --- |
| `/login` | Sign-in: artwork left (from 1024px), form right under the dark logo |
| `/set-password` | Set password from an invite or reset link |
| `/change-password` | Forced change after a temporary password |
| `/no-access` | "This garage isn't active" / "Your account isn't set up yet" |
| `/v/[token]` | Public vehicle history (QR) |
| `/design-system` | Component reference (development only) |
| Not found | "Page not found" card with "Go to My Home" |

### 8.3 Platform console (`/admin`, 26 routes)

Overview, Garages (list, new wizard, detail: overview, subscription, usage, services, team), Pending Approvals, Plans (catalogue, access, add-ons, subscriptions), Garage Features, Masters (vehicles, models, variants; services, plans; locations, cities; parts, brands), Admin Users, Branding, Profile.

### 8.4 Missing screens

| Screen | Why it is needed | Status |
| --- | --- | --- |
| Notifications page (full history) | The bell keeps the last 30 | Planned (PR-149) → UXR-10 |
| Garage switcher | People who work at two garages can't reach the second | Gap → UXR-01 |
| Reports | Release 2 module | Planned (PR-143) |
| Activity log viewer | Audit for owners | Planned (PR-145) |
| Expenses | No module | Proposed (FSD §17) |
| Appointments, Pick & Drop, Leads, Campaigns | Release 2 | Planned |
| Workshop bay board (TV) | Release 3 | Planned (PR-193) |
| Customer-facing estimate approval page | Approve by link | Planned (PR-066) |
| Dark mode toggle | Tokens exist; the app is fixed to light | Gap → UXR-12 |

## 9. Design tokens

All values come from `src/styles/colors.css` (palette) and `src/app/globals.css` (component variables, Tailwind theme). Screens use theme utilities (`bg-card`, `text-muted-foreground`), never hex values.

### 9.1 Colour tokens

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `primary` / `brand-primary` | `#1C70D4` | `#4C93EA` | Primary button, focus ring, links, active nav, chart series 1 |
| `brand-primary-hover` / `-active` | `#1862BC` / `#14529E` | `#6AA6EF` / `#8BBAF3` | Pressed and hover states |
| `brand-primary-subtle` / `info-subtle` | `#E8F1FC` | `#14284A` | Selected row, chosen chip, highlighted match |
| `brand-secondary` | `#FF1619` | `#FF4A4D` | Logo flag mark; chart series 4. Never for errors |
| `background` | `#F6F8F9` | `#131416` | Page surface |
| `card` / `popover` | `#FFFFFF` | `#1E1F23` / `#26272C` | Cards, tables, fields, menus, sheets |
| `muted` / `secondary` / `accent` | `#EEF1F4` | `#1A1B1E` | Tab tracks, hover fills, skeletons |
| `foreground` / `text-primary` | `#09090B` | `#F4F4F5` | Primary text |
| `text-secondary` | `#363636` | `#D4D4D8` | Strong secondary text |
| `muted-foreground` | `#71717A` | `#A1A1AA` | Labels, placeholders, icons at rest |
| `text-link` | `#1862BC` | `#8BBAF3` | Links in text |
| `border` | `#ECEDF0` | `#28292F` | Hairlines |
| `input` | `#E0E2E7` | `#34353C` | Field and outline-button strokes |
| `success` / `-subtle` / `-text` | `#00A965` / `#E3F6EE` / `#007A49` | `#2CC98A` / `#0F2F23` / `#5ADBA6` | Done, healthy |
| `warning` / `-subtle` / `-text` | `#FFCC00` / `#FFF8E8` / `#8C5C1B` | `#FFD633` / `#33290D` / `#F5CB73` | Needs attention |
| `pending` / `-subtle` / `-text` | `#D1A04A` / `#FFF8E8` / `#8C5C1B` | `#E0B466` / `#33290D` / `#F5CB73` | Waiting on a check |
| `error` / `destructive` | `#D34440` (subtle `#FBEAE9`, text `#B02E2A`) | `#F0706C` | Errors, destructive actions |
| `info` | `#1C70D4` (text `#1862BC`) | `#4C93EA` | Active, in motion |

### 9.2 Shape, stroke, depth and motion tokens

| Token | Value | Use |
| --- | --- | --- |
| `--radius` / `radius-md`, `radius-lg` | 6px | Buttons, inputs, selects, menus, badges, tabs, avatars, skeletons |
| `radius-sm` | 4px | Checkboxes |
| `radius-xl` … `radius-4xl` | 16px (capped) | Cards, panels, sheets, dialogs |
| Page surface | 20px | Content surface and its top bar; login artwork |
| `--default-border-width`, `--default-ring-width` | 0.6px | Every border and ring (one device pixel on 2× screens) |
| Focus ring | 3px blue | Fields and buttons on focus |
| `shadow-md` | — | Menus, popovers, comboboxes |
| `shadow-lg` + 10% black scrim with light blur | — | Dialogs and sheets |
| `--motion-fast` | 120ms | Hover and press colour |
| `--motion-medium` | 180ms | Tab content |
| `--motion-slow` | 200ms | Overlays |
| `--motion-chart` | 900ms | Charts growing in once |

## 10. Brand colors

| Colour | Hex | Role | Rules |
| --- | --- | --- | --- |
| CarVolf Blue (primary) | `#1C70D4` | The one interactive colour | One filled blue button per screen or section; current selection; links; focus. Two blue buttons on a screen means one should be outline |
| CarVolf Red (secondary) | `#FF1619` | Brand mark | Belongs to the logo's flag; fourth chart series. **Never** used for errors, warnings, badges or buttons; errors use `error` `#D34440` |
| Matte Black (sidebar) | `#363636` | Identity frame | Sidebar in both themes; carries the white wordmark only |
| Surface Grey | `#F6F8F9` | Page | Behind white cards |

The logo is rendered only through `<Logo>` (`src/components/brand/logo.tsx`) from `public/brand`: dark lettering on light backgrounds, white lettering on the sidebar. Minimum width 112px; clear space at least the height of the "GARAGE" line. Never recoloured, cropped or placed on a busy background.

## 11. Typography

| Role | Implementation |
| --- | --- |
| Interface text | **SJ Pro**, self-hosted (`src/app/fonts`, weights 300–700), loaded with `next/font/local` |
| Codes | **Geist Mono** (`next/font/google`) for Job IDs, registration numbers, part numbers, document numbers |
| Figures | `tabular-nums` for money, quantities, odometer, counters |

**Note on the brief:** the brief names Geist "where already implemented". Geist is implemented only as **Geist Mono** for codes; interface text is SJ Pro, verified in the rendered page. This document keeps SJ Pro. Switching the interface face is a brand decision, not part of this specification. **[Confirm]**

| Style | Size / weight | Use |
| --- | --- | --- |
| Page title | 24px / 600 (measured) | One per page, in the top bar |
| Section / dialog title | 18px / 600 | |
| Card and panel title | 16px / 600 | |
| Body | 14px / 400 | Form values, table cells |
| Label | 14px / 500 | Labels, buttons, table headers, nav |
| Meta | 12px / 400 | Timestamps, helper and error text |
| Badge, sidebar label | 12px / 500 | |
| Stat figure | 24px / 600 tabular, shrinking to 18px in narrow cards | |

Casing: Title Case for labels, headings, buttons, tabs and nav; sentence case for descriptions, helper text, errors and toasts.

## 12. Spacing system

8px base with a 4px micro step.

| Space | Use |
| --- | --- |
| 4px | Icon-to-text in tight places |
| 8px | Between controls in a row; padding inside dropdown lists |
| 16px | Layout margin on every screen size; gap between page sections, between cards, between form sections; stat card padding (small cards) |
| 20px | Padding inside the page surface, its top bar and cards; left and right padding of table cells, so tables line up with the card edge; gap between form fields |
| 24px, 32px | Large separations inside print documents |

Arbitrary values (`mt-[37px]`) are not used.

## 13. Grid system

| Breakpoint | Width | Layout |
| --- | --- | --- |
| Phone | < 768px (designed at 375) | Sidebar becomes a 56px dark bar (menu, logo, bell) with a left drawer; one column; stat cards 2 per row |
| Tablet | 768–1023px (designed at 768) | Sidebar 256px stays open; content about 500px; stat cards 2 per row; page buttons drop below the tabs |
| Desktop | ≥ 1024px | Stat cards 4 per row; garage and branch move to the top bar; detail pages main + 320px side |
| Wide desk | ≥ 1280px (designed at 1280+) | Export CSV shows its label (icon only below 1280px) |

| Grid | Rule |
| --- | --- |
| Stat cards | `grid-cols-2 lg:grid-cols-4`, 16px gap |
| Detail pages | Main column + 320px side panel from 1024px; stacked below |
| Forms | One column up to 720px; paired fields side by side from 768px |
| Branch list | Card grid |
| Tables | Full width of the content; scroll horizontally inside `ScrollRegion` when wider |

## 14. Component library

### 14.1 Inventory

| Layer | Path | Components |
| --- | --- | --- |
| Ghost-UI primitives (54) | `src/components/ui` | accordion, alert, alert-dialog, avatar, badge, bar-list, button, button-group, calendar, card, chart, checkbox, collapsible, combobox, command, context-menu, dialog, donut-chart, drawer, dropdown-menu, empty, field, hover-card, input, input-group, input-otp, item, kbd, label, pagination, popover, presence, progress, radio-group, scroll-area, scroll-region, select, separator, sheet, sidebar, skeleton, slider, sonner (toasts), spinner, switch, table, tabs, textarea, toggle, toggle-group, tooltip, trend-chart, segmented helpers |
| Layout | `src/components/layout` | AppShell, SidebarNav, NavLink, MobileNav, PageHeader, PageTabs, TabsRow, RouteTabs, SectionTabs, QueryTabs, StatCard, EmptyState, DetailList, ListDetailWorkspace, BranchSwitcher, GarageSwitcher (branch menu in the top bar), NotificationsBell, ProfileMenu, PageTransition, PrintButton, ShellFallback, ShowAt |
| Data table | `src/components/data-table` | DataTable, TableToolbar, UrlSelectFilter, FilterChips, ClearFilters, Pagination, ExportCsvButton |
| Forms | `src/components/forms` | Fields (`SelectInput`, `ComboboxInput`, `DatePickerInput` and Form* wrappers), FormField, CatalogPicker, ImageSlot, UnsavedChangesDialog, `useUnsavedChanges` |
| Documents | `src/components/documents` | Document (A4 layout), party rows |
| CarVolf domain (29) | `src/components/carvolf` | StatusBadge (used on 68 screens). Built but **unused**: PlateNumber, VehicleCard, BayCard, PartCard, ServiceCard, PurchaseOrderCard, InvoiceSummary, MetricCard, Stepper, InputStepper, TimeSlots, BottomNav, Fab, FilterBar, PlanCard, ProfileCard, RadioCard, ReviewCard, LeadCard, ChatThread, ColorChip, ChartCard, SectionHeader, TopBar, PageHeader, StatusBar, HomeIndicator, AuthCard |

The unused domain components are the right starting point for the phone layouts recommended in section 24 (UXR-05, UXR-06). Using them introduces no new design system.

### 14.2 Status tags

`StatusBadge` with a tone from `src/config/status.ts`; a 6px rounded rectangle, never a pill; always with a text label.

| Tone | Meaning | Examples |
| --- | --- | --- |
| success | Done, healthy | Completed, Paid, Approved, In Stock, Can Sign In |
| info | Active | In Progress, Checked In, In Service, Awaiting Approval, Pay Later |
| pending | Waiting on a check | Awaiting QC, Quality Check |
| warning | Needs attention | Awaiting Parts, Partial, Low Stock, Estimate, Due, Invite Pending |
| error | Blocked, lost, overdue | RWR, Rejected, Overdue, Out of Stock, Expired (reminder), Suspended |
| neutral | Inactive, closed, not started | Draft, Paused, Delivered, Cancelled, Void, Not Issued |

## 15. Buttons

| Variant | Look | Use |
| --- | --- | --- |
| `default` | Blue fill, white text | The one main forward action per screen or section ("Create Job Card", "Record Payment") |
| `outline` | White, hairline stroke | All other actions (Save as Draft, Export CSV, Print, RWR) |
| `secondary` | Grey fill | Emphasis on a highlighted surface (rare) |
| `ghost` | Text, grey hover | Cancel, toolbar and row actions, Skip |
| `destructive` | Red tint | Void Invoice, Delete, Discard Changes; always behind a confirmation |
| `link` | Blue text | Inline navigation |

| Size | Height | Icon |
| --- | --- | --- |
| `sm` / `icon-sm` | 32px | 14px |
| `default` / `icon` | 40px (measured: Create Job Card 40px, 6px corners, `#1C70D4`) | 16px |
| `lg` / `icon-lg` | 48px | 16px |

Rules: labels are verbs naming the result ("Issue Invoice", never "Submit"); the primary action is last in a row; while pending, a spinner shows and the label stays; icon-only buttons have an `aria-label`; a link styled as a button uses `<Button asChild><Link/></Button>`.

**Gap:** the design system says tablet screens (job card progress, QC, gate) use 48px controls. On the job card at 768px the task toggles are 48px, but Start Work, Print and RWR are 40px (UXR-04).

## 16. Forms

| Element | Specification |
| --- | --- |
| Field | Ghost-UI `Input` / `Textarea` / `InputGroup`: 40px (48px on tablet screens), 6px corners, `input` stroke, 14px text, 3px blue focus ring |
| Label | Above the field, 14px medium, a real `<label for>`; placeholder never replaces it |
| Required | Marked on the label; the server re-validates everything |
| Helper text | One line, 12px muted, under the field ("Blank: due on the day it is issued.") |
| Error | `aria-invalid`, red stroke, one line of 12px `destructive` text linked by `aria-describedby`; the form returns "Check the highlighted fields." |
| Select (≤ ~12 options) | `SelectInput` / `FormSelect`, themed popup with a checkmark; never native `<select>` |
| Long list (states, cities, makes, customers, parts) | `ComboboxInput` / `FormCombobox`: type to filter, keyboard navigation, clear button |
| Date | `DatePickerInput`: calendar with month and year dropdowns, 36px day cells, stores `YYYY-MM-DD` |
| Time | `SelectInput` with 30-minute slots ("9:00 AM") |
| Password | Show/hide button on every password input |
| Money and quantity | Text inputs with numeric keyboard; display formatted on blur (₹1,250.50; 3.5) |
| Line editors | Estimate, invoice, PO and job card lines: one row per line, catalogue picker, totals recomputed live; the server recomputes on save |
| Layout | One column up to 720px; 20px between fields; 16px between sections; actions at the end: Cancel (ghost), secondary (outline), primary (blue) |
| Submit | Enter submits; every `<form>` posts with `method="post"` |
| Unsaved changes | Long forms (estimate, invoice, PO, customer, vehicle, staff, settings, garage profile, job card instructions) ask "Discard changes?" / "You have unsaved changes on this page." with Keep Editing (focused) and Discard Changes (destructive) |
| Secrets | Forms holding passwords clear after success |

## 17. Tables

| Element | Specification (measured where stated) |
| --- | --- |
| Component | `DataTable` for URL-driven lists; `Table` primitives for small fixed tables |
| Header | 44–46px (measured 46), 14px medium muted; sortable columns show an arrow |
| Rows | 14px text, `px-5 py-3`; 60px when a cell has two lines (measured on Job Cards); hairline between rows; hover `bg-muted/50`; pointer cursor when the row opens a record |
| Alignment | Text left; numbers and money right with tabular figures; codes in Geist Mono |
| Combined cells | Name on top, then vehicle and registration in 12px muted |
| Row actions | At the end of the row: ghost icon buttons or one menu |
| Long lists | Server pagination with a sticky header (over ~50 rows) |
| Wide tables | Scroll inside `ScrollRegion`, which becomes a focusable, labelled region only while it overflows |
| States | Skeleton rows while loading, empty, no results for filters (with Clear Filters), error |
| Export | Export CSV (outline, download icon) before the primary button; label hidden below 1280px |

**Gap:** the design system says the primary cell (Job ID, invoice number, name) is a real link so a record can open in a new tab. On Job Cards the rows open on click and are keyboard-focusable, but the table contains no links, so middle-click and "open in new tab" do not work and screen readers do not announce a link (UXR-07).

## 18. Cards

| Card | Specification |
| --- | --- |
| Card | White, 16px corners, hairline stroke, no shadow, 20px padding; one object per card; cards are not nested (use a divider or a `bg-muted` block) |
| Stat card | Label, figure (24px tabular, 18px when narrow), one hint line; 16px padding; 2 per row on phone and tablet, 4 from 1024px |
| Chart card | `TrendChart` (columns with rounded tops, latest period blue, earlier periods muted, amount above each bar, no gridlines), `BarList` for categories, `DonutChart` for five or fewer parts; each keeps a visually hidden data table |
| Branch card | Name, code, Primary badge, status, city, phone, type, active bays |
| Record cards | Job card: progress, visit, tasks, services, parts; vehicle and customer summaries |

## 19. Modals and drawers

| Overlay | Specification | Used for |
| --- | --- | --- |
| **Sheet (drawer)** | Right side, full height; full width on phones, up to 720px from 640px; slides in over a 10% scrim; close ×, Escape, scrim and Cancel all go through the unsaved-changes guard | 14 forms: New Check-In, Customer, Vehicle, Part, Supplier, Staff, Record Part In, Branch, job card quick actions, console garage editors |
| **Left sheet** | 3/4 width, max 384px | Phone navigation |
| **Dialog** | Centred card, 16px corners, `shadow-lg`; title 18px semibold, description 14px muted; focus moves inside on open | 39 uses: confirmations, reasons (void, reject, reopen, RWR), Record Payment, invite links, role matrix |
| **Popover / menu** | `shadow-md`, 8px inner padding | Profile menu, branch menu, notifications, row menus, selects |

Overlays mount through `<Presence>` so they animate in and out (100–200ms, fade and slide); never `{open && <Form/>}`.

## 20. Filters and search

| Element | Specification |
| --- | --- |
| Position | Below the stat cards, right above the table, right-aligned on one line; never inside the primary tabs bar |
| Order | Secondary tabs left; filters next; search **last, far right** |
| Search | One 320px box everywhere (measured), shrinking to 192px when the row runs out of room; magnifier icon; placeholder names what it searches ("job card number, Job ID, registration or customer") |
| Select filters | `UrlSelectFilter`, label inside ("Engineer: All"); bound to the URL |
| Filter chips | `FilterChips`: 32px chips, selected chip blue stroke on `info-subtle`; the default value removes the parameter |
| Secondary tabs | Segmented 40px track, counts after labels ("Pending for Parts 0"); open on the first tab |
| Period | Dropdown (RWR: 7 Days, 30 Days, 90 Days, All Time; Overview: seven periods) |
| URL | Every filter, tab, search and page lives in the URL, so a view can be shared and the export matches it |
| Wrapping | Filters wrap under the secondary tabs, right-aligned, when the line is too narrow |
| No results | EmptyState with Clear Filters |

## 21. Notifications

| Element | Specification | Status |
| --- | --- | --- |
| Bell | Sidebar header (phone: dark top bar); unread badge capped "99+"; refreshes every 60s while visible | Current |
| Popover | "Notifications", Mark All Read; tabs Activity (last 30 stored) and Alerts (live: low stock, overdue over 30 days, awaiting parts, branch and staff limits) | Current |
| Item | Title, one-line body, relative time, unread dot; opening marks read and goes to the record | Current |
| Empty | Compact EmptyState (24px icon, 13px text): "No notifications yet" / "Nothing needs attention at this branch" | Current |
| Toasts | Sonner, bottom right; used after saves and background results ("Checked in as CVG001_0142.") | Current |
| Inline alerts | `Alert` blocks for page-level warnings (for example "No live plan…" on Subscription) | Current |
| Notifications page | Full history with filters | Planned → UXR-10 |

Toasts never replace inline validation: form errors stay under the field.

## 22. Confirmation patterns

| Action type | Pattern | Example |
| --- | --- | --- |
| Destructive, irreversible | Dialog naming the object, destructive button, Cancel focused | "Void invoice INV-0052?" with a required reason |
| Needs a reason | Dialog with one reason field (no unsaved guard) | Reject estimate, Reopen job card, Pause, RWR, Deactivate garage |
| Typed confirmation | Type the code to enable the button | Archive, restore or erase a garage (console) |
| Possible duplicate | Show the matches; save only after the user confirms ("Save Anyway", "Add Anyway", "Create Anyway") | Duplicate customer mobile; second open visit for a vehicle |
| Discard work | "Discard changes?" with Keep Editing and Discard Changes | Leaving a dirty form |
| One-time secret | Dialog showing the link once with Copy | Give Login Access, temporary owner password |
| Reversible | No confirmation; toast with the result | Mark task done, tick handover check |

**Gap:** confirmations use `Dialog`; `AlertDialog` (`role="alertdialog"`) is available but unused. For destructive confirmations, `AlertDialog` gives screen readers the right role and blocks closing by clicking the scrim (UXR-08).

## 23. Responsive layouts

| Area | Desktop (≥ 1024px) | Tablet (768px) | Phone (375px) |
| --- | --- | --- | --- |
| Shell | 256px sidebar; garage and branch in the top bar | 256px sidebar stays open; garage and branch under the logo | 56px dark bar: menu, logo, bell; left drawer navigation |
| Top bar | Title, description, garage/branch, profile with name and role | Title, truncated description, profile with name and role | Title, wrapped description, profile initials |
| Primary tabs | All visible; buttons on the tab line | Visible; buttons drop to their own row | Scroll horizontally with an edge fade; buttons on their own row |
| Stat cards | 4 in a row | 2 per row | 2 per row |
| Filters row | One line with secondary tabs | Secondary tabs on one line, filters and search on the next | Each filter on its own line; search full width |
| Tables | Full width | Horizontal scroll | Horizontal scroll |
| Detail pages | Main + 320px side panel | One column | One column |
| Forms | Up to 720px | Up to 720px | Full width |
| Drawers | 720px right | 720px right | Full screen |
| Export CSV | Label from 1280px, icon below | Icon | Icon |

## 24. Mobile behavior

Observed at 375 × 812:

- The dark top bar holds the menu, logo and bell; the profile initials sit in the page's top bar.
- The menu opens a left drawer with the garage, branch and all nav groups; it closes with ×, Escape or the scrim.
- Primary tabs scroll sideways; the active tab scrolls into view.
- On Job Cards, the title, tabs, buttons, four stat cards, secondary tabs, two filters and search come before the first row: the table starts about one and a half screens down.
- Tables keep their desktop columns and scroll sideways; on a phone only the first one or two columns are visible.

Recommendations (all with existing components):

| ID | Recommendation |
| --- | --- |
| UXR-05 | Below 768px, render key lists (Job Cards, Ready to Deliver, Check-In, Outstandings, Vehicles & Customers) as stacked cards using the unused `VehicleCard`, `PlateNumber` and `StatusBadge`, one card per row with code, vehicle, status and amount |
| UXR-06 | Below 768px, collapse stat cards into one horizontally scrolling strip, and put filters behind one "Filters" button that opens a bottom sheet (`Sheet side="bottom"`) |
| UXR-09 | Keep the primary action reachable on long phone pages with the unused `Fab` (bottom right, 56px) on list pages |

## 25. Accessibility

| Area | Current | Status |
| --- | --- | --- |
| Standard | WCAG 2.1 AA; axe scans run in the Playwright suite on key pages | Current |
| Keyboard | Every control reachable; "Skip to Content" link; visible focus ring (3px blue; white on the sidebar); rows focusable | Current |
| Forms | Real labels, `aria-invalid`, `aria-describedby` errors; Enter submits | Current |
| Colour | Status always has a label; sidebar contrast 4.4–12.1:1; active nav 4.9:1 | Current |
| Scrolling regions | `ScrollRegion` is labelled and focusable while it overflows | Current |
| Charts | Visually hidden data table with each chart | Current |
| Motion | All motion collapses under `prefers-reduced-motion` | Current |
| Icons | Icon-only buttons have `aria-label`; decorative icons `aria-hidden` | Current |
| Touch | 40px default; 48px on tablet screens (partly, UXR-04) | Partial |
| Field boundaries | Field stroke `#E0E2E7` is about 1.3:1 against white; WCAG 1.4.11 asks 3:1 | Gap → UXR-11 (open decision 1 in the design system) |
| Table rows | No link semantics (UXR-07) | Gap |
| Confirmations | `role="dialog"` instead of `alertdialog` (UXR-08) | Gap |

## 26. Loading states

| Case | Pattern |
| --- | --- |
| Page navigation | No route `loading.tsx` (React would hold a skeleton for 300ms on every navigation). The old page stays until the new one is ready, then cross-fades |
| Shell | `ShellFallback` while the session loads (session reads sit inside `<Suspense>`) |
| Slow section | Its own `<Suspense>` with `Skeleton` blocks in `bg-muted` (used in 4 places) |
| Tables | Skeleton rows |
| Buttons | Spinner beside the kept label while the action runs; the button is disabled |
| Charts | Grow in once (900ms) after data arrives |
| Bell | Count refreshes in the background; "Couldn't load notifications. Check your connection." on failure |

## 27. Error states

| Case | Pattern | Text |
| --- | --- | --- |
| Field | Under the field, red | "Enter a 10-digit mobile number starting with 6–9." |
| Form | Message above the actions | "Check the highlighted fields." |
| Rule refused by the server | Message in the form or dialog, in the product's words | "INV-0052 isn't paid. Record the payment or allow Pay Later first." |
| Screen failed to load | Error panel inside the shell; sidebar stays usable | "This page couldn't load" / "Try again. If it keeps happening, send the reference below to CarVolf support." with Try Again and a reference code |
| Not found | Full page with the logo | "Page not found" / "The link may be mistyped, or the record was removed. Check the address, or start again from your home screen." with "Go to My Home" |
| No access | Full page | "This garage isn't active" / "Your account isn't set up yet" |
| Rate limit | Message with retry time | Exports, set-password, gate OTP |
| Offline | Not handled specially | Gap → UXR-13 |

## 28. Empty states

`EmptyState`: a 40px icon, one sentence title, one sentence description, and the one next action when the person can take it. `size="compact"` (24px icon, 13px text) in narrow panels.

| Kind | Rule | Example |
| --- | --- | --- |
| Nothing yet, can create | Say why and offer the action | "No Job Cards here" / "Use Create Job Card for a vehicle in the workshop. Completed inspections and approved estimates open one too." |
| Nothing yet, can't create | Say when it will fill | "Invoices appear here once Job Cards are completed." |
| No results | Suggest what to try, offer Clear Filters | "No invoices match" / "Try an invoice number, Job ID, customer, mobile or registration, or clear the filters." |
| Panel | Compact | "No payments in the last six months." |
| Not built yet | Say what is coming, no fake data | "No documents or photos" / "RC, insurance and inspection photo uploads arrive with file storage." |

The empty message renders below the table, outside the scroll box, so it stays visible at 375px. **Gap:** the customer Invoices tab still reads "Invoices appear here once billing starts in phase 5." (UXR-14; FSD §4.6).

## 29. Interaction patterns

| Pattern | Behaviour |
| --- | --- |
| Open a record | Click a row (pointer cursor); Back returns to the list with filters kept in the URL |
| Primary action | Top right on the primary tab line; one per screen |
| Create | Drawer for short forms (check-in, customer, part); full page for documents with lines (estimate, invoice, PO, job card) |
| Save | Spinner on the button; success toast; drawer closes; list refreshes |
| Document lifecycle | Draft → Send/Issue/Place → read-only; corrections by void and reissue, or new version |
| Workflow buttons | The record shows only the next valid actions for its status (Start Work, Work Complete, Issue Invoice) |
| Tabs | Underline primary tabs slide their 2px bar; segmented secondary tabs slide a white highlight; the first tab is the default |
| Print | Print button opens the A4 page; the browser's print prints it |
| Branch switch | Header menu; the page reloads scoped to the branch |
| Hover | 120ms colour change; rows `bg-muted/50` |
| Destructive | Confirmation dialog naming the object (section 22) |
| Duplicates | Warn and show matches before saving |
| Gate | Large controls: scan QR or type the 6-digit OTP; attempts left shown |

## 30. UX gaps and recommendations

| ID | Recommendation | Area | Priority |
| --- | --- | --- | --- |
| UXR-01 | Add a garage switcher to the profile menu for people with two or more garages (server action exists) | Navigation | High |
| UXR-02 | Global search (`Command`, ⌘K) for Job ID, registration, customer, mobile and document numbers | Navigation | Medium |
| UXR-03 | Use one name for the dashboard: sidebar "Dashboard" vs page "Overview" | Copy | Low |
| UXR-04 | Apply `size="lg"` (48px) to the job card, QC and gate action buttons on tablet widths, as the design system requires | Tablet | High |
| UXR-05 | Card layout for key lists below 768px using `VehicleCard`, `PlateNumber`, `StatusBadge` | Phone | High |
| UXR-06 | Phone: stat cards in one scrolling strip; filters behind a Filters button in a bottom sheet | Phone | Medium |
| UXR-07 | Make the primary cell of every `DataTable` row a real link (open in new tab, link semantics), as the design system requires | Tables, a11y | High |
| UXR-08 | Use `AlertDialog` for destructive confirmations | A11y | Medium |
| UXR-09 | `Fab` for the primary action on long phone lists | Phone | Low |
| UXR-10 | Notifications page with full history (PR-149) | Notifications | Medium |
| UXR-11 | Darken the input stroke token to reach 3:1 (`--border-strong` in `colors.css`) | A11y | Medium [Confirm] |
| UXR-12 | Theme toggle in My Profile; dark tokens exist, `<html>` is fixed to light | Theme | Low [Confirm] |
| UXR-13 | Offline notice and retry for tablets in the workshop and at the gate | Reliability | Medium |
| UXR-14 | Fix the outdated customer Invoices empty text | Copy | Low |
| UXR-15 | Tablet (768–1023px): collapse the sidebar to an icon rail (the `sidebar` primitive supports it) to give tables about 200px more | Tablet | Medium |
| UXR-16 | Simplified favicon (wolf-head mark); the full wordmark is unreadable at 16–32px | Brand | Low |
| UXR-17 | Replace the login artwork if "Batter Hands" and "Powered by Tota Mistri" are unintended | Brand | Low [Confirm] |
| UXR-18 | Label the Email, WhatsApp, SMS and quiet-hours alert settings "Coming soon" until messaging ships | Settings | Medium (FSD F-4) |
| UXR-19 | Page descriptions are cut with "…" at tablet width (Job Cards, Overview); keep them to about 40 characters or allow two lines below 1024px | Layout | Low |

## 31. Open decisions

| # | Decision | Section |
| --- | --- | --- |
| U-1 | Interface typeface: keep SJ Pro (implemented) or move to Geist (named in the brief) | 11 |
| U-2 | Strict WCAG 1.4.11 for field boundaries | 25 |
| U-3 | Dark mode in Release 1 or later | 8.4, 30 |
| U-4 | Phone card layouts (UXR-05) for which lists first | 24 |
| U-5 | Corrected login artwork and favicon | 30 |
