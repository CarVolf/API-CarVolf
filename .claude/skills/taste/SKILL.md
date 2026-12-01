---
name: taste
description: House rules for anything a person will read or see in CV Garage — UI copy, dashboard screens, HTML/React components, docs, commit messages and PR text. Load before writing or changing any page, component, empty state, error message, email or README section, and when reviewing UI for "AI slop" (generic gradients, emoji, filler copy, card soup).
---

# Taste: CV Garage writing and UI

CV Garage is a tool people use all day at a service counter and in a workshop bay:
service advisors, technicians, accountants, owners, and car owners checking an invoice.
Design for speed of reading and accuracy, not for a landing-page screenshot.
When a rule here conflicts with an instinct to "make it pop", the rule wins.

## Writing

**Voice:** plain, specific, calm. Write like a competent service manager talking to a colleague.

Do:
- Use the garage's own nouns: job card, bay, estimate, invoice, part number, odometer, GSTIN, registration number.
- Lead with the fact or action. "3 parts below reorder level", not "Here's a quick look at your inventory!"
- Buttons are verbs naming the result: "Create Job Card", "Record Payment", "Void Invoice". Never "Submit", "Go", "Let's Go".
- Errors say what happened and what to do: "Part number already exists. Search for it instead." Never "Oops!" or "Something went wrong" when we know the cause.
- Empty states say why it's empty and offer the one next action: "No open job cards. Create one from an appointment."
- Numbers are exact and formatted: ₹12,450.00, 2 Jan 2027, 45,210 km. Use tabular figures in tables.
- Title Case for labels, headings, buttons, tabs and nav ("Registration Number", "Awaiting Parts"). Sentence case for descriptions, helper text, errors and toasts. (Ghost-UI rule.)

Never write:
- Filler openers/closers: "Welcome to your all-in-one…", "Seamlessly", "Effortlessly", "Unlock", "Supercharge", "Elevate", "Empower", "Streamline your workflow", "In today's fast-paced world", "Let's dive in", "Happy wrenching!".
- Hype adjectives: powerful, robust, cutting-edge, next-gen, intuitive, beautiful, magical, revolutionary.
- Emoji in UI, headings, docs, commit messages or logs. (A status icon from the icon set is fine.)
- Exclamation marks, except in a genuine warning ("Unsaved changes will be lost").
- Rhetorical questions, triads for rhythm ("fast, simple, and secure"), or "not just X, but Y".
- Restating the heading in the description. If a description adds nothing, delete it.
- Placeholder Latin or fake names like "John Doe"/"Acme"; use realistic Indian garage data (e.g. "MH 12 AB 3456", "Maruti Swift VXi", "Brake pads — front").

Docs, commits and PRs: say what changed and why, in that order. No marketing summary, no "This PR introduces…" preamble, no bulleted list of every file.

## UI

**Read `docs/design/design-system.md` before building any screen.** It is the CarVolf UI spec: CarVolf identity
(logo, #1C70D4 blue, matte-black sidebar) on Ghost-UI foundations (hairlines, quiet greys) in Medusa UI
structure (semantic tokens, compact type scale, status tags), with concentric corners (16px cards). Components are Base UI components styled in `src/components/ui`;
tokens live in `src/app/globals.css`. Use `bg-ui-*`, `text-ui-*`, `border-ui-*`, `txt-*`, and the radius scale (`rounded-control`, `rounded-card`, `rounded-surface`, …);
never hex values, primitives (`--cv-*`, `--gh-*`) or stock Tailwind palette colours (`bg-blue-500`, `text-gray-600`).

### Layout and density
- Data first. A dashboard page is mostly tables, lists and forms. Cards are for genuinely separate objects, not a wrapper around every block ("card soup").
- Sizing: 40px controls with 14px text by default, 48px table rows; tablet screens (job sheet, QC, gate) use `size="large"` (48px). Never native `<select>`/date/time inputs: use `src/components/forms/fields.tsx`.
- Motion comes from the global system in `globals.css` (Base UI data-starting/ending-style transitions); don't add per-component animations or keyframes.
- One primary action per screen, top right of the page header. Secondary actions are `outline`/`ghost`.
- Align to a consistent grid; use the spacing scale (4/8/12/16/24/32). No arbitrary `mt-[37px]`.
- Tables: left-align text, right-align numbers and money, monospace or `tabular-nums` for IDs and amounts, sticky header on long lists, row actions at the end of the row.
- Every list has loading, empty, error and "no results for this filter" states designed, not just the happy path.

### Colour and type
- Neutral surfaces; blue marks only the primary action, the current selection and links. Status colour comes from `src/config/status.ts` via `<Badge color=…>`; never pick a tag colour inline.
- Never rely on colour alone — pair with a label or icon. Check contrast (WCAG AA, 4.5:1 for text).
- Google Sans Flex for text; `txt-numeric` (tabular figures) for money and quantities; `font-mono` for Job IDs, part and registration numbers. Hierarchy via size and weight, at most 3 sizes per screen.
- Dark mode must work through tokens; never hard-code `bg-white`, `text-black`, hex values.
- Depth is a hairline (`hairline border-ui-border-base`), not a shadow. Shadows only on menus, popovers and dialogs.
- Destructive actions use `variant="danger"` behind a confirmation dialog.
- Render the logo only through `<Logo>` from `src/components/brand/logo.tsx`; never recolour or redraw brand assets in `public/brand`.

### Banned patterns (the "AI slop" list)
- Purple/indigo/blue-to-pink gradients, gradient text, glassmorphism, glow shadows, blurred blobs or "aurora" backgrounds.
- Hero sections, marketing banners or illustrations inside the app.
- Giant rounded `rounded-3xl` cards with huge padding and a single number; KPI tiles with fake sparkline decoration or invented "+12% vs last week" deltas.
- Emoji as icons; icon-in-a-coloured-circle next to every heading.
- Decorative animation: bouncing, floating, staggered fade-ins on page load, parallax. Motion is for feedback only (≤150ms, respects `prefers-reduced-motion`).
- Centered body text, ALL-CAPS paragraphs, over-wide text lines (> ~75 characters).
- Lorem ipsum, fake testimonials, fake metrics, stock-photo avatars.
- Toasts for things that should be inline validation.

### Interaction and accessibility
- Every control is keyboard reachable with a visible focus ring; forms submit on Enter.
- Labels are real `<Label htmlFor>`; placeholder is never the only label.
- Destructive actions (void invoice, delete part, adjust stock) need a confirm step naming the object: "Void invoice INV-2027-0142?"
- Optimistic UI only where rollback is safe; money and stock changes wait for the server.
- Show who/when on audit-relevant records (created by, last updated).

## Self-check before finishing UI work
1. Remove every word that would still make sense on any other product's dashboard.
2. Scan for anything on the banned list above.
3. Check empty, loading, error and permission-denied states exist.
4. Check the screen at 375px wide and in dark mode.
5. Check numbers, dates and currency use `src/lib/format.ts`.
6. Compare against `/design-system` (dev only) for spacing, type and component use.
