---
name: gumasta-ui-router
description: >-
  Routes Gumasta UI work to the right design skill by surface: customer e-commerce
  (DryTuch, HexBee, Nish Crafts shop), store/ecom admin dashboard (Next.js),
  manufacturing desk (separate), or React Native mobile ERP. Use when building or
  redesigning web pages, admin UI, storefront, checkout, store admin orders, or
  mobile screens; when the user mentions UI/UX skills, premium e-commerce, dashboard
  design, shadcn, or template-looking generic AI UI.
---

# Gumasta UI skill router

Read **before** large UI changes. Pick **one primary aesthetic per surface** — never reuse the same card-heavy template for storefront and admin.

## 0. Non-negotiables (this repo)

| Constraint | Rule |
|------------|------|
| Multi-surface | See `gumasta-multi-surface-isolation.mdc` — scope CSS, no global `.card` leaks |
| Minimal change | `gumasta-minimal-change.mdc` — preserve APIs, auth, tenant filters |
| Manufacturing | `gumasta-manufacturing-desk.mdc` + `Mfg*` components — **not** generic shadcn admin |
| Mobile ERP | `react-native-erp.mdc` + existing tokens (`ui.tsx`, `mfg-ui.tsx`) |

**Inspect codebase first** — tokens, layouts, existing shop themes (`hexbee-reference`, store shells), admin routes under `apps/web`.

## 1. Which skill to apply

| You are working on | Primary skill | Secondary |
|------------------|---------------|-----------|
| **Customer shop** (DryTuch, tenant domain, product PDP, cart, checkout, marketing) | `frontend-design` | `ui-ux` |
| **Store admin** (orders, catalog, analytics, `/admin`, ecommerce desk) | `dashboard-design` | `frontend-production-shadcn`, `shadcnspace` |
| **Cross-cutting UI polish** (typography, palette, a11y, “looks AI”) | `ui-ux` | surface-specific above |
| **Next.js implementation** (forms, tables, shadcn, App Router) | `frontend-production-shadcn` | `shadcnspace` for blocks |
| **React Native** (`apps/mobile`) | This repo's `react-native-erp` rule | `ui-ux` for patterns only — **no** web shadcn in RN |

Install upstream skills once: `bash scripts/install-cursor-ui-skills.sh` (see `.cursor/skills/README.md`).

## 2. DryTuch / shop vs admin (user directive)

**Customer website (e.g. DryTuch):**

- Premium editorial / luxury e-commerce — strong photography, product grid, filters, PDP, cart/checkout
- Mobile-first, human-crafted hierarchy — **not** SaaS dashboard cards on the homepage
- Use `frontend-design` context gathering before pixels

**Store admin dashboard:**

- Dense, calm **enterprise SaaS** — sidebar, tables, filters, bulk actions, order queues
- **Not** the same visual as the storefront (no hero gradients on admin)
- Use `dashboard-design` build pipeline or audit checklist

## 3. Master prompt (apply on large ecom UI tasks)

Act as senior e-commerce product designer, UX architect, and frontend engineer.

Design a premium platform with a **distinct** visual identity — not generic AI templates.

**Customer site:** editorial homepage, product grids, filtering, PDP, cart/checkout, responsive.

**Admin:** professional SaaS hierarchy — products, orders, inventory, customers, analytics; search, filters, pagination, bulk actions.

**Design rules:** no generic AI dashboard on shop; no emoji icons; deliberate type and whitespace; design tokens; loading / empty / error / success states; a11y.

**Stack:** Next.js, React, TypeScript, Tailwind, shadcn/ui where the surface already uses it.

**Workflow:** inspect code → define design system + page architecture → implement → preserve all API/business logic → refine at desktop + mobile widths.

## 4. Gumasta paths (quick map)

| Area | Path hints |
|------|------------|
| Tenant shop / HexBee | `apps/web` store theme, `html[data-store-theme='hexbee']` |
| Store admin | `apps/web` admin / store routes, ecommerce modules |
| Manufacturing | `apps/web/src/app/(manufacturing)/` — separate rules |
| Mobile desk | `apps/mobile/src/` feature folders |

## 5. When user says “use skills”

1. Run or confirm `install-cursor-ui-skills.sh`
2. Open the matching upstream `SKILL.md` under `~/.cursor/skills/<name>/`
3. Follow **Context Gathering** in `frontend-design` before redesign
4. For admin, run `dashboard-design` build or audit mode
5. Report: surface chosen, skill used, files touched, what was **not** changed
