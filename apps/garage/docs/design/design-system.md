# CarVolf UI

The design system for CarVolf Garage, built from three sources:

- **CarVolf identity** (from the original CarVolf CRM prototype): the logo, `#1C70D4` blue as the one brand colour, a matte-black sidebar carrying the white wordmark, and quiet greys around it.
- **Ghost-UI foundations**: neutral palette, 0.6px hairlines instead of shadows, plain copy, Lucide-based icons. The source spec is kept in [`design/ghost-ui-source.md`](ghost-ui-source.md).
- **Medusa UI structure**: semantic token names (`bg-base`, `fg-subtle`, `tag-green-text`), a compact type scale for data-heavy screens, status tags, and variant names. Its preset was read for reference only and is not installed.

Corner shapes follow the current concentric-radius guidance (Apple HIG, 2025) on a Material 3 Expressive-style ladder, with 16px cards.

| Where | What |
| --- | --- |
| `src/app/globals.css` | All tokens: primitives, semantic, component aliases, Tailwind theme, type utilities |
| `src/components/ui/*` | Base UI components styled to this spec |
| `src/components/brand/logo.tsx` | The only way to render the wordmark |
| `public/brand/` | Official brand assets (see [Brand assets](#brand-assets)) |
| `src/config/status.ts` | Domain status → tag colour |
| `src/lib/format.ts` | ₹, number, date and km formatting |
| `/design-system` (dev only) | Live specimen of tokens and components |

---

## Principles

1. **Blue for one thing.** Everything is grey except the primary action, the current selection and links. If two buttons on a screen are blue, one of them should be secondary.
2. **Data first.** Screens are mostly tables, forms and lists. Decoration that doesn't help someone read a job card is removed.
3. **Hairlines, not shadows.** Depth comes from a 0.6px line and a one-step background change. Shadows exist only for things that float (menus, dialogs).
4. **State is never colour alone.** Every coloured state also has a text label, an icon or a heavier stroke.
5. **Same token everywhere.** Components use semantic tokens (`bg-ui-bg-subtle`), never primitives (`--cv-blue-500`) or hex values.
6. **The logo is untouchable.** Use the files in `public/brand` through `<Logo>`; never recolour, redraw, crop or put it on a busy background.

---

## Brand assets

| File | Use |
| --- | --- |
| `public/brand/carvolf-logo.svg` | Dark lettering: login, documents, light backgrounds (`<Logo variant="dark">`) |
| `public/brand/carvolf-logo-white.svg` | White lettering: sidebar, dark backgrounds (`<Logo variant="light">`) |
| `public/brand/powered-by.svg` | "Powered by CarVolf" seal for garage-branded screens and documents |
| `public/brand/thank-you-lettering.svg` | Thank-you line on invoices and receipts |
| `public/brand/login-banner.jpg` | Sign-in screen artwork (from the original 2.9 MB PNG, re-encoded) |
| `src/app/icon.png`, `apple-icon.png` | App icon (CarVolf App Icon) |

The two logo SVGs are byte-identical copies of the originals. Minimum width 112px; keep clear space of at least the height of the "GARAGE" line on all sides. The logo's red flag mark (`#DE181B` family) belongs to the logo only and is not a UI colour.

---

## Colour

### Brand

| Token | Value | Use | Contrast |
| --- | --- | --- | --- |
| `bg-interactive` / `brand` (`--cv-blue-500`) | `#1C70D4` | Primary button, active nav item, focus ring, links, chart series 1 | White text 4.86:1; as text on white 4.86:1 |
| `bg-interactive-hover` (`--cv-blue-600`) | `#0759BD` | Hover/pressed; text on blue tints | White text 6.62:1 |
| `bg-highlight` (`--cv-blue-50`) | `#EAF2FC` | Selected row, highlighted match | |
| `fg-interactive` (dark mode) (`--cv-blue-400`) | `#5C9DEB` | Links and focus on dark | 6.67:1 on `#121212` |

### Sidebar

Dark in both themes; it carries the white logo.

| Token | Value | Contrast on `#363636` |
| --- | --- | --- |
| `sidebar-bg` | `#363636` (Ghost-UI "MattBlack"; `#1A1A1A` in dark mode) | |
| `sidebar-fg` | `#C3CBD6` nav text | 7.39:1 |
| `sidebar-fg-strong` | `#F6F8F9` user name, hover | 11.3:1 |
| `sidebar-label` | `#A6B3C2` section labels, role | 5.67:1 |
| `sidebar-icon` | `#8D9EB2` | 4.41:1 |
| `sidebar-active-bg` / `-fg` | `#1C70D4` / white | 4.86:1 |
| `sidebar-focus` | white (blue on matte is only 2.48:1) | 12.1:1 |

### Neutrals (light / dark)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg-base` | `#FFFFFF` | `#121212` | Cards, tables, inputs on focus |
| `bg-subtle` | `#F8F8F8` | `#202020` | The main content surface behind cards |
| `bg-component` | `#F1F2F4` | `#202020` | Segmented controls, skeletons, inner blocks |
| `bg-field` | `#F8F8F8` | `#202020` | Input fill |
| `fg-base` | `#202020` | `#F2F2F2` | Primary text (16.3:1) |
| `fg-subtle` | `#4B5565` | `#A3ACBA` | Secondary text, table headers (7.5:1) |
| `fg-muted` | `#636D7D` | `#8B94A3` | Placeholders, meta, timestamps (≥ 4.67:1 on every light surface) |
| `fg-icon` | `#95A0B2` | `#8B94A3` | Resting icons only (2.6:1, never text) |
| `border-base` | `#E6E6E6` | `#333333` | The hairline: cards, dividers, table rows |
| `border-strong` / `border-field` | `#C8CDD5` | `#454B55` | Input and secondary-button outlines |

### Status tags

Six colours, each a set of `bg` / `text` / `icon` / `border`, with text at least 4.5:1 in both themes.

| Colour | Meaning | Used for (`src/config/status.ts`) |
| --- | --- | --- |
| green | Done, healthy | Completed, Paid, Approved, In Stock |
| blue | Active, in motion | In Progress, Awaiting Approval |
| purple | Waiting on a check | Awaiting QC |
| orange | Needs attention | Awaiting Parts, Partial, Low Stock |
| red | Blocked, lost, overdue | RWR, Rejected, Overdue, Out of Stock |
| neutral | Inactive, not started, closed | Draft, Paused, Delivered, Cancelled, Unpaid |

### Component aliases

`globals.css` maps the generic token names the components use (`--background`, `--muted-foreground`, `--input`…) onto CarVolf tokens, so a primitive that says `text-muted-foreground` or `border-input` still renders CarVolf colours. `--muted-foreground` maps to `fg-muted`, not `fg-subtle`: the components use "muted" for placeholders, weekday labels and meta, which is exactly what `fg-muted` is for, so a placeholder looks the same in an `Input`, a `Textarea`, a `Select` and the calendar. Feature code never uses these alias names; it uses `ui-*` tokens.

### Charts

Series order: CarVolf blue, navy `#182E6F`, orange `#FF6E32`, sky `#A7DEFF`, periwinkle `#CECFFF` (`--chart-1…5`). Prefer bars and lines; use a donut only for part-to-whole with five or fewer slices.

**Which chart:** money or counts over time (monthly trends) use the column chart, `TrendChart` (`src/components/ui/trend-chart.tsx`): rounded pillars (full pills, the CarVolf style), the latest period in CarVolf blue, earlier periods in `--chart-muted`, the amount above each bar, short stubs for empty periods, no gridlines or Y axis. Comparisons across categories (payment methods, RWR reasons, stages) use `BarList`. Part-to-whole with four or five groups uses a donut with the total in the centre (Workshop Status).

Charts grow in once on load: Recharts series spread `useChartMotion()` (`src/components/ui/chart-motion.ts`: 900ms ease-out, later series start 140ms after the one before); HTML bars (segmented bars, `BarList` in `src/components/ui/bar-list.tsx`, usage meters) use the `cv-grow-x` utility with `--cv-i` to stagger. Both are instant under reduced motion. Tooltips fade in over 180ms; the hover cursor is a soft `bg-subtle` column. Every chart keeps its visually hidden data table.

---

## Typography

**Google Sans Flex** for all interface text, self-hosted through `next/font` as a variable font (weight plus optical size, which the browser sets from the font size). It has true tabular figures, so money columns use the same family. **Google Sans Code** is used for codes. Weights: 400 body, 500 labels/buttons/"plus" styles, 600 headings.

| Utility | Size / line | Weight | Use |
| --- | --- | --- | --- |
| `h1-core` | 24 / 32 | 600 | Page title (one per page) |
| `h2-core` | 18 / 28 | 600 | Section title, dialog title |
| `h3-core` | 16 / 24 | 500 | Card title, panel title |
| `txt-compact-medium` | 14 / 20 | 400 | Body default, form values, table cells |
| `txt-compact-small` | 13 / 20 | 400 | Secondary text, helper and error text |
| `txt-compact-small-plus` | 13 / 20 | 500 | Table headers, small buttons |
| `txt-compact-medium-plus` | 14 / 20 | 500 | Labels, buttons, nav |
| `txt-compact-xsmall` | 12 / 20 | 400 | Meta, timestamps |
| `txt-compact-xsmall-plus` | 12 / 20 | 500 | Tags, sidebar section labels |
| `txt-small` / `txt-medium` / `txt-large` | 13 / 14 / 16 | 400 | Multi-line paragraphs (taller line height) |
| `txt-numeric` | inherits | inherits | Money, quantities, odometer, counters (tabular figures) |
| `font-mono` | inherits | inherits | Job IDs, part numbers, registration numbers |

Use only the sizes in this scale, one size per role: page title (`h1-core`), card or section title (`h3-core`), body (`txt-compact-medium`), labels and captions (`txt-compact-small`/`xsmall`). Don't invent in-between sizes.

---

## Shape, space and depth

### Corner radius: concentric scale

A nested element's radius equals its container's radius minus the padding between them, so curves stay parallel. A component that can also stand alone gets a fixed fallback (the control radius).

| Token | Value | Use |
| --- | --- | --- |
| `rounded-dialog` | 24px | Dialogs, sheets |
| `rounded-surface` | 20px | The main content surface beside the sidebar; login artwork |
| `rounded-card` | 16px | Cards, panels, table containers, image wells (`rounded-media`) |
| `rounded-menu` | 14px | Menus, popovers, comboboxes |
| `rounded-control-lg` | 12px | Large buttons (40px), nav items, segmented controls |
| `rounded-control` | 10px | Buttons and inputs (32px), selects, search |
| `rounded-inner` | 8px | Blocks inside a card with 8px inset, menu items (14 − 6), swatches, skeletons |
| `rounded-tag` | full | Status tags, counters, avatars |
| `rounded-check` | 5px | Checkboxes |

Tables have no radius of their own; the card around them does.

### Control sizes

Based on WCAG 2.5.8 (24px minimum target), Apple HIG (44pt) and Material (48dp) touch guidance, for a tool used at desks and on workshop tablets:

| Size | Height | Text | Use |
| --- | --- | --- | --- |
| `small` | 32px | 13px | Dense toolbars, table row actions |
| `base` (default) | 40px | 14px | Buttons, inputs, selects, date pickers everywhere |
| `large` | 48px | 16px | Tablet screens (job sheet progress, QC, gate), primary mobile actions |

Table rows are 48px (`py-3`, 14px text); sidebar items 40px; menu and select options at least 36px; checkboxes 16px with a 40px row.

### Spacing

Ghost-UI's steps: 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 60 (Tailwind `0.5 1 1.5 2 2.5 3 4 5 6 8 10 12 15`). Content padding 16 on mobile and 32 on desktop; card padding 16 (12 for `size="sm"`); gaps between form fields 20, between controls 8; table cells `px-4 py-3`; drawer padding 24.

### Borders

`hairline` (device-aware: 0.6px on 2× screens, 1px on 1× screens, where 0.6px would disappear) plus side variants `hairline-t/-b/-l/-r`, coloured with `border-ui-border-base`. They are deliberately not named `border-*` so `tailwind-merge` doesn't drop them.

### Elevation

| Token | Use |
| --- | --- |
| none (hairline) | Cards, tables, panels |
| `shadow-elevation-flyout` | Dropdowns, popovers, comboboxes, toasts |
| `shadow-elevation-modal` | Dialogs and sheets, over `bg-ui-bg-overlay` (30% black) |

### Motion

CSS transitions driven by Base UI's `data-starting-style` / `data-ending-style` attributes, defined once in `globals.css` (the "Motion" block) and keyed by each component's `data-slot`. Transitions rather than keyframes, so a popup closed mid-open reverses smoothly; opacity, `scale` and `translate` only (GPU-composited).

| Token | Duration | Use |
| --- | --- | --- |
| `--motion-fast` | 120ms | Hover, press, focus colour; tooltips; menus closing |
| `--motion-medium` | 180ms | Selects, comboboxes, dropdown menus, popovers opening; tab content |
| `--motion-slow` | 260ms | Dialogs (fade + 0.97 scale), overlays |
| `--motion-sheet` / `--motion-sheet-exit` | 420ms / 240ms | Side sheets glide in on `--ease-emphasized` (`cubic-bezier(.32,.72,0,1)`) and leave quicker on `--ease-exit` |
| `--motion-chart` | 900ms | Charts and bars growing in |

Easing: `--ease-standard` (`cubic-bezier(.2,0,0,1)`) to enter, `--ease-exit` (`cubic-bezier(.4,0,1,1)`) to leave, `--ease-emphasized` for large surfaces settling (sheets, charts).

**Mounting overlays.** Never write `{open && <Form open />}`: Base UI doesn't animate a popup that mounts already open, and unmounting cuts the exit short. Wrap it: `<Presence open={open}>{(o) => <Form open={o} />}</Presence>` (`src/components/ui/presence.tsx`) mounts it closed, opens it next frame and unmounts after the exit.

**Page changes.** `PageTransition` (`src/components/layout/page-transition.tsx`) wraps every page body in React's `<ViewTransition>`, keyed by pathname: the old page fades out over `--motion-fast`, the new one fades in rising 6px over `--motion-slow`. Tab, filter and sheet changes on the same page (`?tab=`, `?new=1`) don't play it. The root is unnamed (`view-transition-name: none`), so the sidebar never moves, and `::view-transition` lets clicks through. Browsers without View Transitions just swap the page.

**Tabs.** One white pill slides to the active tab on every segmented track (`useSegmentedTrack({ pill: true })` plus `segmentedPill`). A clicked URL tab gets the pill at once, before the route commits; the clicked sidebar link takes the blue fill at once too (`useLinkStatus` in `NavLink`).

**No route loading skeletons.** Don't add `loading.tsx` under `(garage)` or `admin`. Once a skeleton shows, React holds it for at least 300ms, which made every navigation take 330ms when the server answered in 60ms. Without it, a click keeps the current page until the new one is ready (usually under 100ms), and the pending link/tab state answers the click right away. A slow section inside a page gets its own `<Suspense>` with a small fallback; never wrap the whole page.

No animation library: CSS, Base UI states, Recharts and the browser's View Transitions cover every case with nothing to download. No bounce, no scale on press. Everything collapses under `prefers-reduced-motion`. The Motion library (motion.dev) is reserved for layout and gesture work (e.g. the R3 workshop board); don't add it for simple transitions.

---

## Icons

Lucide via `lucide-react`, with a global stroke of 1.5.

- Sizes: 16 inline and in normal buttons, 14 in small (32px) buttons, 18 in the sidebar, 20 in toolbars, 24 standalone, 40 in empty states.
- Colour: `text-ui-fg-icon` at rest, `text-ui-fg-base` when the icon is the content, white on the active nav item. Selected states also thicken the stroke to 2 (automatic under `aria-current="page"` or `data-selected`).
- Icon-only buttons need an `aria-label`. Use vendors' own marks for WhatsApp, UPI apps and Google. No emoji as icons.

---

## Layout

- **App shell:** 256px matte-black sidebar with the white wordmark, a section label and nav items (blue fill when active). Content sits on a `bg-subtle` surface with 20px corners, inset 8px from the window; cards on it are white. The surface opens with a white top bar (the page title, see Page header) with the profile menu at its right: initials, name and role (initials only below `md`), opening a menu with Sign Out. From `lg` up the garage name with the active branch under it (console: "Platform Console") sits just left of the profile, before a hairline divider; with two or more branches it opens a Switch Branch menu, with one it is a plain label. Below `lg` the name and the branch switcher stay under the logo in the sidebar, so each shows once. Below `md` the sidebar becomes a 56px dark bar above it.
- **Sign-in:** banner artwork on the left (from `lg`, 20px corners, inset 8px), form on the right under the dark wordmark.
- **Page header:** `h1-core` title, an optional one-line description, and actions on the right (they stay right-aligned when the header wraps), with the primary action last. Both columns are top-aligned and the actions row is pulled up 4px, so a 40px button row centres on the 32px title line and the title never drops.
- **Width:** forms max 720px; tables use the full width; detail pages use a main + 320px side panel grid from `lg`.
- **Breakpoints:** design and test at 375 (phone), 768 (tablet: technicians and the gate) and 1280+ (desk).
- **Touch:** default controls are 40px; tablet screens (job sheet progress, QC, gate) use `size="large"` (48px).

---

## Components

### Buttons

| Variant | Look | Use |
| --- | --- | --- |
| `primary` | Blue fill, white text | One per screen or section: the main forward action |
| `secondary` | White, strong hairline | All other actions (Save as Draft, Export, Print) |
| `inverted` | Near-black fill | Rare: emphasis on a highlighted surface |
| `transparent` | Text only, grey hover | Cancel, toolbar and row actions |
| `danger` | Red fill | Destructive actions (Void Invoice, Delete Part); always behind a confirmation dialog |
| `link` | Blue text | Inline navigation in text or tables |

Sizes: `small` 32, `base` 40, `large` 48, and `icon` (40), `icon-small` (32) and `icon-large` (48). Show a spinner and keep the label while pending; disabled at 40% opacity.

### Selects, search and dates

Never use the browser's native `<select>`, date or time inputs; use `src/components/forms/fields.tsx`:

| Need | Component | Notes |
| --- | --- | --- |
| Short fixed list (≤ ~12) | `SelectInput` / `FormSelect` | Themed popup, checkmark on the current value |
| Long or searchable list (states, cities, makes, customers) | `ComboboxInput` / `FormCombobox` | Type to filter, keyboard navigation, clear button |
| Date | `DatePickerInput` / `FormDatePicker` | Calendar with month/year dropdowns, 36px day cells, stores `YYYY-MM-DD` |
| Time | `SelectInput` with 30-minute slots | Shows "9:00 AM", stores `HH:mm` |

List filters use `UrlSelectFilter` (the same themed select, bound to the URL).

### Drawers

Right-side sheets are cards docked to the right edge of the screen: full height, flat corners and no border on that edge, `rounded-dialog` (24px) on the open side, hairline border and the modal shadow. 720px wide on desktop for forms (480px for simple panels), the full width minus the inset on phones, 24px padding. They slide in straight from their edge (translate only: no fade or scale, so the card never shifts vertically) over a 30% scrim that fades, and leave quicker than they arrive. The phone menu slides the same way from the left.

### Tabs

One tab switcher everywhere, the segmented control (`src/components/ui/segmented.ts`): a `bg-component` track (`rounded-control-lg`, 4px padding, 4px between items) holding 36px items with 16px side padding in `txt-compact-medium-plus`; the active item sits on a white pill with a hairline that slides from tab to tab (`segmentedPill`, see Motion). `<Tabs>` (in-page panels), `RouteTabs` (sections with their own URLs) and `QueryTabs` (`?tab=` views) all use it. Tabs sit under the page title with 24px to what follows (`segmentedGap`, applied by `RouteTabs` and `QueryTabs` themselves, so pages don't add their own margin); optional counts follow the label in `text-ui-fg-muted`. When a track is wider than its column it scrolls: the active tab is scrolled into view and the edge with more tabs behind it fades (`useSegmentedTrack`, used by all three). Filters are chips, not tabs.

### Filter chips

`FilterChips` (`src/components/data-table/filter-chips.tsx`) binds a short set of values to one query param (`?status=approved`), keeps the other params and resets the page. 32px chips with a hairline; the selected chip has a blue hairline on `bg-highlight` with text in `fg-interactive-hover` (#0759BD, 6:1), because the brand blue on the tint is below 4.5:1 at 13px. Choosing the default value removes the param.

### Page layout

The page title and description form the top bar: `PageHeader` renders them in a white bar running edge to edge across the top of the content surface, with a hairline under it, and keeps their right side clear for the profile menu that `AppShell` pins there. `PageHeader` must therefore be the first thing a page renders. The branch switcher and notifications stay in the sidebar header (phone: dark bar). Order: top bar → page actions (right-aligned, primary action last) → optional summary strip (stat cards, or the job strip on visit pages) → tabs → content, 24px apart. The summary strip stays above the tabs so its numbers remain visible whichever tab is open. When a page has tabs or filter chips right under the top bar, its actions share that row instead of taking their own: `TabsRow` puts the tabs left and the actions (filters first, then buttons) facing them on the right. From 768px up they always stay on one line and a tab track that runs out of room scrolls; on phones the actions wrap under the tabs. Never give such a page a separate actions row: pass no `actions` to `PageHeader` and put the buttons in the `TabsRow` of the first tab bar, even when stat cards sit between the title and the tabs. Don't override `TabsRow` to wrap on wider screens; let the tab track scroll. `tests/guardrails/tabs-row.test.ts` fails the build when a page with tabs gives `PageHeader` its actions.

**Stat cards** (`StatCard`): label, the figure, one hint line. Figures are `txt-numeric` semibold at 24px, shrinking to 18px in a narrow card so they're never clipped; money drops zero paise (₹2,82,510) while tables and documents always show paise. Stat grids are two per row on phones and all in one row from 1024px (`grid-cols-2 lg:grid-cols-4`), 24px above the tabs.

**Codes** (registrations, Job IDs, invoice and WO numbers) are inline `font-mono` spans and never break across lines; put them in a span even inside descriptions.

### Inputs

`rounded-control`, `bg-field` fill, strong hairline, 40px (48px on tablet screens), 14px text. Focus turns the border blue and the background white. `Textarea`, the combobox field and any `InputGroup` (field with addons) use exactly the same classes; in a group the group draws the border and the inner control is borderless, and buttons inside a field are 32px (`icon-small`) with 4px to the edge. Errors use `aria-invalid`, a red border and one line of `txt-compact-xsmall text-ui-fg-error` below, linked with `aria-describedby`. Labels go above the field.

### Unsaved changes

Long forms warn before work is lost: `useUnsavedChanges(dirty)` (`src/components/forms/use-unsaved-changes.ts`). While `dirty` is true, reload, tab close and external links get the browser's own prompt; in-app links and Back/Forward get one themed dialog, "Discard changes?" / "You have unsaved changes on this page." with Keep Editing (secondary, focused) and Discard Changes (danger), and only navigate once confirmed. Pass `formState.isDirty && !pending` (wrap with `open &&` in sheets) and render `unsaved.dialog` once; in a sheet, inside `SheetContent` so it stacks over it.

- Sheets and dialogs: `const close = unsaved.guardOpenChange(onOpenChange)` and use `close` for the `Sheet`'s `onOpenChange` and the Cancel button, so ×, Escape, the scrim and Cancel all ask. After a successful save call the raw `onOpenChange(false)`.
- A save that leaves the page calls `unsaved.markSaved()` before `router.push`; a save that stays calls `form.reset(values)`, so the form is clean again. Programmatic navigation and server-action redirects are never intercepted.
- `confirmDiscard()` resolves true at once when nothing is dirty; use it for any other custom close.
- Skip it for one-field confirm dialogs (reject reason, void reason). A link that must never ask takes `data-unsaved-ignore`.

### Tags

`<Badge color="green">Paid</Badge>`, a capsule. Always take the colour and label from `status.ts`. Tags are not buttons; filters use chips.

### Tables

- Header `txt-compact-small-plus text-ui-fg-subtle`, rows `txt-compact-medium` at 48px, hairline between rows, `hover:bg-ui-bg-base-hover`.
- Left-align text; right-align numbers and money (`txt-numeric`); use `font-mono` for IDs.
- Customer and vehicle share a cell: name on top, then vehicle and registration in `txt-compact-xsmall text-ui-fg-muted`.
- Row actions at the end of the row (transparent icon buttons or one menu).
- Every table has loading (skeleton rows), empty, no-results-for-filter and error states; lists over about 50 rows paginate on the server with a sticky header.
- `DataTable` for URL-driven lists; the `Table*` primitives (`src/components/ui/table.tsx`) for small fixed tables. Both carry the same density, so don't hand-roll `<table>` markup.
- Wide tables scroll inside `ScrollRegion`: while the table overflows it is a named region (`aria-label`, from the caption or `label`) that takes keyboard focus. When the table fits, the scroll box is dropped so the `DataTable` header sticks to the top of the page. Cards clip with `overflow: clip` (not `hidden`) so sticky headers work inside them.
- The empty and no-results message renders below the table, outside the scroll box, so it stays on screen at 375px.
- Opening a row: render the primary cell (Job ID, invoice number, name) as a `<Link>` so it has link semantics and opens in a new tab, and pass `onRowClick` for the rest of the row. `DataTable` ignores clicks that start on links, buttons, fields or menus inside the row, so cells don't need `stopPropagation()`.
- CSV export: a list that can be exported gets `ExportCsvButton` (`src/components/data-table/export-button.tsx`) in the page header actions, before the primary action: `secondary`, download icon, label "Export CSV". It links to the list's `export` route with the page's search params minus `page`/`size`, so the file matches the search, filters, tab and sort on screen, and renders only with the module's `export` right. The route is a `GET` handler of about 20 lines on `exportCsv` (`src/server/export.ts`; `exportPlatformCsv` for the console), which re-checks the right, rate-limits per user, writes the `export` audit entry and returns a dated `text/csv`. Reuse the list query with `exportListParams` (no pagination, `EXPORT_ROW_LIMIT` rows) and pass the route's context as its `scope`. Columns: what the table shows plus identifiers (document numbers, Job ID); dates ISO in India time, money as rupees with 2 decimals (`paiseToCsv`), status labels from `src/config/status.ts`, phones through `formatMobile`. Never export secrets, tokens or bank account numbers.

### Cards

White, 16px corners, hairline, no shadow, on the `bg-subtle` surface. A card is one object (a job, a customer, a payment summary). Don't nest cards; use a divider or an `rounded-inner` `bg-subtle` block instead.

### Feedback

Inline validation for form errors; toasts only for background results. Destructive actions confirm in a dialog that names the object ("Void invoice INV-2026-0418?"). Empty states: a 40px icon, one sentence, the one next action (`EmptyState`; `size="compact"` gives a 24px icon and 13px text for narrow panels such as the notification feed). Skeletons use `bg-ui-bg-component`, no shimmer (`Skeleton`, `PageSkeleton`).

### Dialogs

Centred card: `rounded-dialog`, `hairline border-ui-border-base`, the modal shadow, 24px padding. Title `h2-core text-ui-fg-base`, description `txt-small text-ui-fg-subtle` (sheets use the same title and description). The footer is a plain right-aligned row with no background or radius of its own, so nothing breaks the 24px corners.

---

## Content

- **Tone:** neutral and matter-of-fact. Name the thing and stop.
- **Casing:** Title Case for labels, headings, buttons, tabs and nav; sentence case for descriptions, helper text, errors and toasts.
- **Length:** labels 1–3 words; helper and error text one line.
- **Garage vocabulary:** Job ID, job sheet, bay, estimate, gate pass, RWR, odometer, GSTIN, HSN/SAC.
- **Numbers:** `formatINR` (₹1,23,456.00), `formatDate` (12 Jan 2027), `formatKm` (42,310 km).
- **User content stays as written** (Hinglish notes and reviews are not rewritten).
- **No emoji**, no exclamation marks except real warnings, no marketing words.

---

## What changed from the sources

| Source | Change | Why |
| --- | --- | --- |
| Ghost-UI | Red accent `#FF1947` replaced by CarVolf blue `#1C70D4` | CarVolf brand (logo and original CRM) |
| Ghost-UI | SJ Pro replaced by Google Sans Flex + Google Sans Code | Owner's choice; one family with tabular figures |
| Ghost-UI | `#95A0B2` kept for icons only; text greys darkened | 2.6:1 is unreadable as text |
| Ghost-UI | 0.6px on 2× screens, 1px on 1× | 0.6px disappears on standard monitors |
| Ghost-UI | Mobile type ladder replaced by compact 12–24px scale | Dashboards show many rows |
| Ghost-UI | Hover states, flyout and modal shadows added | Desktop use |
| Original CRM | 8px corners replaced by the concentric scale (16px cards) | Current guidance; owner asked for larger corners |
| Original CRM | Kept: blue primary, matte-black sidebar, white logo, blue active item | Identity |
| Medusa UI | Shadow borders replaced by hairlines; Inter replaced by Google Sans Flex | Ghost-UI foundations, brand font |

---

## Open design decisions

1. **Input boundaries vs WCAG 1.4.11.** Field outlines (`#C8CDD5` at 0.6px) are about 1.6:1; strict AA wants 3:1 for a control's boundary. Fields stay identifiable by fill, label and position. For strict compliance, set `--border-field` to about `#8E97A6` (one line).
2. **Favicon.** The app icon is the full wordmark, which is unreadable at 16–32px. A simplified wolf-head mark would work better as a favicon.
3. **Login banner.** The artwork's headline reads "Batter Hands" (likely "Better") and its corner credit says "Powered by Tota Mistri". Supply a corrected export if either is unintended.
4. **White-label garages.** Plan: garage logo on documents and in the sidebar header, with the "Powered by CarVolf" seal below; the app theme stays CarVolf's. Confirm.
5. **Dark mode.** Tokens are ready (`.dark` on `<html>`); no toggle yet.
