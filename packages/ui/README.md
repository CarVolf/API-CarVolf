# @bms-carvolf/ui

CarVolf UI: the Ghost-UI component kit (Base UI / Radix + Tailwind v4). Spec: apps/garage/docs/design/design-system.md.

Import entries are listed in `package.json` → `exports`. Tests: `pnpm --filter @bms-carvolf/ui test` (if present).

## Using it in an app

- `globals.css` imports `@bms-carvolf/ui/styles.css` so Tailwind scans the kit, after the three `@bms-carvolf/design-tokens/*.css` files.
- `next.config.ts` lists the package in `transpilePackages`.
- Design rules (no pill shapes, 1px strokes) are enforced on this package by each app's `check:design`. Spec: `apps/garage/docs/design/design-system.md`.
- Third-party UI libraries are peer dependencies, so the app's single copy of React, Radix and Base UI is used.
