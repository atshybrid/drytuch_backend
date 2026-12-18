# Gumasta Cursor UI skills

## Project skill (always in repo)

| Skill | Purpose |
|-------|---------|
| **gumasta-ui-router** | Picks storefront vs admin vs mobile; Gumasta isolation rules |

## Upstream skills (install on your Mac once)

Installs into `~/.cursor/skills/` for use in this and other projects:

| Skill | Source | Use for |
|-------|--------|---------|
| `frontend-design` | [better-web-ui](https://github.com/aladicf/better-web-ui) | Customer e-commerce / marketing UI |
| `dashboard-design` | [design-skills](https://github.com/valewnrt/design-skills) | Admin / SaaS dashboards, tables |
| `ui-ux` | [notmehul/skills](https://github.com/notmehul/skills) | Palettes, type, UX audit |
| `frontend-production-shadcn` | [codex-frontend-skill](https://github.com/wzx2002/codex-frontend-skill) | Next.js + shadcn production UI |
| `shadcnspace` | [shadcnspace](https://github.com/shadcnspace/shadcnspace) | Blocks, dashboards, templates |

```bash
# From repo root
bash scripts/install-cursor-ui-skills.sh
```

Manual (if you prefer `npx skills`):

```bash
npx skills add valewnrt/design-skills
npx skills add notmehul/skills --skill ui-ux
npx skills add wzx2002/codex-frontend-skill
npx skills add shadcnspace/shadcnspace
```

Clone `better-web-ui` frontend-design via the install script (no official npx one-liner in docs).

## React Native

No separate GitHub skill required in-repo: use **`.cursor/rules/react-native-erp.mdc`** + **`gumasta-ui-router`** (mobile row). Optional: `ui-ux` for spacing/a11y patterns only.

## Agent hint

In chat: *“Use gumasta-ui-router — DryTuch storefront”* or *“admin orders dashboard, dashboard-design”*.
