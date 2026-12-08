# CarVolf Garage docs

Everything written about the product lives here. The repository root keeps only `README.md` (setup and architecture), `CLAUDE.md` and `AGENTS.md` (instructions for coding agents; `next dev` rewrites `AGENTS.md`).

## Business

The numbered folders (`01-business`, then `02-…`) hold the business and product documents. Each Markdown file is the source; `npm run docs:export` writes its `.html` and `.pdf` beside it.


- [Business overview](01-business/01-business-overview.md) (also as [web page](01-business/01-business-overview.html) and [PDF](01-business/01-business-overview.pdf)): Business Requirements Document for CarVolf BOS: market, segments, pain points, value proposition, plans and pricing, business requirements with what is available vs planned, MVP scope, goals, metrics, assumptions, risks and open decisions.
- [Product requirements](01-business/02-product-requirements.md) (also as [web page](01-business/02-product-requirements.html) and [PDF](01-business/02-product-requirements.pdf)): PRD for CarVolf BOS: users, personas, journeys, the 18 modules evaluated against the product, numbered requirements PR-001 onwards with phase, MoSCoW priority and status, non-functional requirements, dependencies, acceptance criteria and roadmap.
- [User roles and permissions](01-business/03-user-roles-permissions.md) (also as [web page](01-business/03-user-roles-permissions.html) and [PDF](01-business/03-user-roles-permissions.pdf)): platform and garage roles, garage and branch isolation, multi-garage users, rights per module, the Role × Module × Action matrix with permission IDs PERM-001 onwards, each marked verified or proposed.
- [Business workflows](01-business/04-business-workflows.md) (also as [web page](01-business/04-business-workflows.html) and [PDF](01-business/04-business-workflows.pdf)): 30 end-to-end workflows (WF-01 onwards) from garage onboarding to reports, with triggers, actors, steps, status diagrams, validations and business rules BR-001 onwards, each marked verified, partial or proposed.
- [Partner and investor brief](01-business/09-partner-investor-brief.md) (also as [web page](01-business/09-partner-investor-brief.html) and [PDF](01-business/09-partner-investor-brief.pdf)): problem, product, differentiation, business model, status, technology, go-to-market, partnership models, risks; market, traction, team and the ask are marked to supply before sharing.
- [MVP status and roadmap](01-business/10-mvp-status-and-roadmap.md) (also as [web page](01-business/10-mvp-status-and-roadmap.html) and [PDF](01-business/10-mvp-status-and-roadmap.pdf)): what the MVP has built, the gaps before a paying pilot, the 3-month pilot plan, and the Year 1–5 roadmap (grow, scale, differentiate, expand) with milestones, team, technical evolution, risks and decisions.
- [Business document](01-business/11-business-plan.md) (also as [web page](01-business/11-business-plan.html) and [PDF](01-business/11-business-plan.pdf)): the business in one place as of 6 Dec 2026: problem, solution, market and segments, plans and revenue streams, go-to-market, operations, team, financial plan, risks and decisions; figures not in the repository are marked to confirm.
- [Five-year roadmap](01-business/12-five-year-roadmap.md) (also as [web page](01-business/12-five-year-roadmap.html) and [PDF](01-business/12-five-year-roadmap.pdf)): Dec 2026 – Nov 2031 with current status (monorepo, staging, console 2FA, Android app), the open gaps before a paying pilot, Year 1–5 themes, milestones, team, technical evolution and decisions. Replaces the status sections of document 10.
- [Brand and marketing guide](01-business/13-brand-and-marketing-guide.md) (also as [web page](01-business/13-brand-and-marketing-guide.html) and [PDF](01-business/13-brand-and-marketing-guide.pdf)): the one reference for CarVolf outside the app: brand structure and audiences, approved messages and claims, voice, logo rules, colour and type, art direction, platform formats, and the AI playbook with a brand context block and ready prompts for Gemini, ChatGPT, Google Flow and other image and video tools. Includes the logo gallery with clear space and misuse examples, colour swatches with RGB and contrast, and SJ Pro type specimens.
- [Social media marketing plan](01-business/14-social-media-marketing.md) (also as [web page](01-business/14-social-media-marketing.html) and [PDF](01-business/14-social-media-marketing.pdf)): goals by phase, audiences, brand rules for social (logo, colours, type, imagery, templates), voice and key messages, claims not to make yet, channels, content pillars, campaign plan, a four-week calendar, sample posts, community management, consent, measurement, team and decisions.

Exported PDFs carry a CarVolf cover page (white wordmark on the matte band) and a branded footer; web pages show the wordmark in the header and contents rail. Documents 01–10 pick this up the next time they are exported.

## Product and UX

- [Functional specification](02-product-ux/05-functional-specification.md) (also as [web page](02-product-ux/05-functional-specification.html) and [PDF](02-product-ux/05-functional-specification.pdf)): FSD for the 20 product modules: features and user actions with the right each needs, field definitions with validation messages and examples, business logic, statuses, error and empty states, notifications and acceptance criteria; requirements FR-001 onwards, each marked available, partial, planned or proposed.
- [UI/UX specification](02-product-ux/06-ui-ux-specification.md) (also as [web page](02-product-ux/06-ui-ux-specification.html) and [PDF](02-product-ux/06-ui-ux-specification.pdf)): the existing CarVolf UI as built: philosophy and principles, information and navigation architecture, layout and sidebar, the full screen inventory, tokens, brand colours, typography, spacing and grid, components and patterns, desktop/tablet/phone behaviour, accessibility and states, with UX gaps as recommendations UXR-01 onwards.

## Technical

- [Technical architecture](03-technical/07-technical-architecture.md) (also as [web page](03-technical/07-technical-architecture.html) and [PDF](03-technical/07-technical-architecture.pdf)): the existing architecture (Next.js 16 modular monolith, Better Auth, Drizzle on Neon Postgres, Vercel Blob, Sentry, Vercel and Neon in Singapore; Supabase not used), with diagrams for the system, request lifecycles and sign-in, folder structure, stack inventory, environments and deployment, decisions, trade-offs, risks and proposed improvements IMP-01 onwards.
- [Database design](03-technical/08-database-design.md) (also as [web page](03-technical/08-database-design.html) and [PDF](03-technical/08-database-design.pdf)): the existing PostgreSQL schema (69 tables DB-001 – DB-069, from the migration snapshot) with ER diagrams, columns, keys, constraints, indexes, timestamps, audit and soft delete; the multi-tenancy design and proposed hardening (tenant-aware foreign keys, row-level security); retention, migrations, seed data; and proposed tables DB-101 onwards, clearly marked.

## Plan

- [Roadmap](plan/roadmap.md): releases and phases, what's done, decisions taken and what's still open before the pilot.
- [Screens](plan/screens.md): one section per screen (route, module, layout, rules, data).

## Architecture

- [Data model](architecture/data-model.md): tables, tenancy, numbering, money, stock ledger, indexes.

## Design

- [Design system](design/design-system.md): CarVolf UI tokens, typography, layout, tabs, sheets, forms, tables, charts, motion and copy rules. Every screen follows it.
- [UI audit](design/ui-audit.md): the full-page audit against the design system, with every item fixed, decided or accepted.
- [Ghost-UI source](design/ghost-ui-source.md): the original Ghost-UI guidelines the design system builds on (reference only).

## Operations

- [Runbook](operations/runbook.md): deploying on Vercel + Neon (Singapore), environment variables, migrations, backups and the restore drill, monitoring, incidents, data protection.
- [Performance](operations/performance.md): how the heaviest queries were measured and indexed, and how to measure again.

## Reference

- [legacy](reference/legacy/) and [legacy-data](reference/legacy-data/): documents and seed data carried over from the HTML prototype. Read-only; the app's seed data lives in `src/server/db/seed/data/`.
