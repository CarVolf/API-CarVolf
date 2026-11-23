# CarVolf Garage docs

Everything written about the product lives here. The repository root keeps only `README.md` (setup and architecture), `CLAUDE.md` and `AGENTS.md` (instructions for coding agents; `next dev` rewrites `AGENTS.md`).

## Business

The numbered folders (`01-business`, then `02-…`) hold the business and product documents. Each Markdown file is the source; `npm run docs:export` writes its `.html` and `.pdf` beside it.


- [Business overview](01-business/01-business-overview.md) (also as [web page](01-business/01-business-overview.html) and [PDF](01-business/01-business-overview.pdf)): Business Requirements Document for CarVolf BOS: market, segments, pain points, value proposition, plans and pricing, business requirements with what is available vs planned, MVP scope, goals, metrics, assumptions, risks and open decisions.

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

- [Runbook](operations/runbook.md): deploying on Vercel + Neon (Mumbai), environment variables, migrations, backups and the restore drill, monitoring, incidents, data protection.
- [Performance](operations/performance.md): how the heaviest queries were measured and indexed, and how to measure again.

## Reference

- [legacy](reference/legacy/) and [legacy-data](reference/legacy-data/): documents and seed data carried over from the HTML prototype. Read-only; the app's seed data lives in `src/server/db/seed/data/`.
