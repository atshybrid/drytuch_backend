# Gumasta — Cursor agent setup

This repo uses **project rules** (`.cursor/rules/`) plus **Cursor Skills** (user-level) for development, maintenance, and release.

## UI / e-commerce skills (Next.js + React Native)

| Step | Action |
|------|--------|
| **Router** | `.cursor/skills/gumasta-ui-router/SKILL.md` — storefront vs admin vs mobile |
| **Install once** | `bash scripts/install-cursor-ui-skills.sh` → `~/.cursor/skills/` |
| **Web rule** | `gumasta-ecom-ui-skills.mdc` (store/admin/mobile UI globs) |
| **Mobile** | `react-native-erp.mdc` (always for `apps/mobile`) |

Upstream: frontend-design, dashboard-design, ui-ux, frontend-production-shadcn, shadcnspace — see `.cursor/skills/README.md`. Inspired by [agency-agents](https://github.com/msitarzewski/agency-agents), but **Gumasta-specific** (DB safety, manufacturing, Coolify, mobile release).

## How to work with the agent

| Goal | What to say / use |
|------|-------------------|
| **Feature / bug in code** | Normal Agent chat; rules auto-apply. Prefer **minimal diffs** (see `gumasta-minimal-change.mdc`). |
| **Explore codebase** | Ask to search, or use **explore** subagent for broad lookups. |
| **Mobile + API local test** | `pnpm dev:api`, `pnpm dev:web`, `apps/mobile` + `local-dev-vs-release-api` rule. **Not** production API unless smoke test. |
| **Production deploy** | `./infrastructure/coolify/deploy-remote.sh` — see `gumasta-deploy-production.mdc`. **No** wipe SQL in deploy. |
| **Release APK** | `apps/mobile/scripts/build-release-apk.sh` with Gradle on `/Volumes/Storage` — see `gumasta-mobile-release.mdc`. |
| **PR / review** | Ask for **Bugbot** or follow `gumasta-code-review.mdc`. |
| **DB / seed / reset** | **Stop** — read `gumasta-local-database.mdc`; backup first; never auto-run wipe targets. |

## Rule map (personas)

| Persona | Rule file | When it applies |
|---------|-----------|-----------------|
| Core workflow | `gumasta-agent-workflow.mdc` | Always |
| Minimal change | `gumasta-minimal-change.mdc` | Always |
| Local DB safety | `gumasta-local-database.mdc` | Always |
| Mobile / RN ERP | `react-native-erp.mdc`, `local-dev-vs-release-api.mdc` | Mobile work |
| Mobile release | `gumasta-mobile-release.mdc` | `apps/mobile/**` |
| Deploy / ops | `gumasta-deploy-production.mdc` | `infrastructure/**`, deploy scripts |
| SRE / VPS ops | `gumasta-sre-ops.mdc` | `infrastructure/**`, CI, deploy scripts |
| Manufacturing desk | `gumasta-manufacturing-desk.mdc` | `apps/*/manufacturing/**` |
| Code review | `gumasta-code-review.mdc` | Reviews / before merge |
| ID card studio | `idcard-design.mdc` | `reference/idcard/**`, HRM id-card bridge |
| Platform API | `platform-mobile-vs-web-api.mdc` | API URL / tenant domains |
| Multi-surface isolation | `gumasta-multi-surface-isolation.mdc` | Shared web CSS, cross-industry work |
| E-com / admin UI skills | `gumasta-ecom-ui-skills.mdc`, `gumasta-ui-router` skill | Storefront, admin, RN UI redesign |

## Post-deploy smoke (production)

```bash
curl -sf https://api.gumasta.amoghnya.in/api/v1/health/live
curl -sf https://cofoods.amoghnya.in/api/v1/health/live
```

## Optional: install more personas from agency-agents

Only cherry-pick; do **not** bulk-install marketing/generic agents.

```bash
git clone --depth 1 https://github.com/msitarzewski/agency-agents /tmp/agency-agents
cd /tmp/agency-agents
./scripts/install.sh --tool cursor --agent engineering-minimal-change-engineer,engineering-code-reviewer,engineering-mobile-release-engineer,engineering-sre,support-infrastructure-maintainer --dry-run
```

Gumasta already merges SRE/infra ideas into `.cursor/rules/gumasta-sre-ops.mdc` — prefer that over duplicating full agency markdown files.

Merge other useful bits into `.cursor/rules/` manually — never override Gumasta DB/deploy rules.
