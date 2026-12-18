.PHONY: up down logs reset status health install db-setup db-setup-local db-backup dev doctor test-api mobile-dev require_docker mfg-migrate-check mfg-migrate-apply mfg-dev-ready db-industry-status db-use-mfg db-use-cafe db-create-mfg db-create-cafe

# Load monorepo root .env for Prisma / API (schema lives in packages/database)
ifneq (,$(wildcard ./.env))
include .env
export
endif

require_docker:
	@command -v docker >/dev/null 2>&1 || { \
		echo ""; \
		echo "ERROR: docker command not found."; \
		echo "  1. Install Docker Desktop: https://www.docker.com/products/docker-desktop/"; \
		echo "  2. Open Docker Desktop and wait until it is running"; \
		echo "  3. Retry: make up"; \
		echo ""; \
		exit 1; \
	}

# Start all local infrastructure services
up: require_docker
	docker compose up -d
	@echo ""
	@echo "Gumasta local stack started."
	@echo "  PostgreSQL:       localhost:$${POSTGRES_PORT:-5433}"
	@echo "  Redis:            localhost:6379"
	@echo "  MinIO API:        http://localhost:9000"
	@echo "  MinIO Console:    http://localhost:9001  (minioadmin / minioadmin)"
	@echo "  pgAdmin:          http://localhost:5050  (admin@gumasta.local / admin)"
	@echo "  Redis Commander:  http://localhost:8081"

# Stop all services (keep data volumes)
down: require_docker
	docker compose down

# Follow logs from all services
logs: require_docker
	docker compose logs -f

# Stop services and delete all volumes (fresh database)
reset: require_docker
	docker compose down -v
	docker compose up -d
	@echo "Stack reset complete. Run: make db-setup"

# Show container status
status: require_docker
	docker compose ps

# Install Node dependencies
install:
	pnpm install

# Backup current DATABASE_URL database (run before deploy / risky migrations)
db-backup:
	@bash scripts/db-backup.sh

# Prisma generate + push schema + seed (requires .env + running Postgres)
db-setup:
	@test -f .env || (echo "Missing .env — run: cp .env.example .env" && exit 1)
	pnpm db:generate
	pnpm db:push
	pnpm db:seed

# Homebrew PostgreSQL on macOS (no Docker) — uses user@localhost:5432
db-setup-local:
	@test -f .env || (echo "Missing .env — run: cp .env.example .env" && exit 1)
	@createdb gumasta 2>/dev/null || true
	@psql -d gumasta -f infrastructure/docker/init-schemas.sql
	@DATABASE_URL="postgresql://$$(whoami)@localhost:5432/gumasta" pnpm db:generate
	@DATABASE_URL="postgresql://$$(whoami)@localhost:5432/gumasta" pnpm db:push
	@DATABASE_URL="postgresql://$$(whoami)@localhost:5432/gumasta" pnpm db:seed
	@echo ""
	@echo "Local DB ready. Update .env:"
	@echo "  DATABASE_URL=postgresql://$$(whoami)@localhost:5432/gumasta"

# Manufacturing production migrations (safe check / apply)
mfg-migrate-check:
	bash scripts/mfg-prod-migrate.sh --check

mfg-migrate-apply:
	bash scripts/mfg-prod-migrate.sh --apply

# Safe manufacturing + branch web deploy to production (rsync + migrate + rebuild api/web)
mfg-deploy-remote:
	bash scripts/mfg-prod-deploy-remote.sh

# Wipe ALL local seed data — keep only owner 9876543210 (empty manufacturing tenant)
mfg-packaging-uoms:
	@test -f .env || (echo "Missing .env" && exit 1)
	psql "$$DATABASE_URL" -f infrastructure/local/mfg-packaging-uoms.sql

mfg-wipe-owner-only:
	@test -f .env || (echo "Missing .env" && exit 1)
	psql "$$DATABASE_URL" -f infrastructure/local/local-wipe-keep-owner-only.sql

# Cafe mobile demo (9100100007 / 2468) — safe after mfg-wipe-owner-only
cafe-demo-seed:
	pnpm --filter @gumasta/database db:seed-cafe-demo

# Android dev: forward phone localhost:3000/8081 → Mac (after adb connect)
mobile-adb-reverse:
	adb reverse tcp:3000 tcp:3000
	adb reverse tcp:8081 tcp:8081
	adb reverse --list

# Kill stray Expo/Metro on 8081/8082 (fixes "port already in use" / pid 84139)
mobile-metro-kill:
	@for port in 8081 8082; do \
	  pid=$$(lsof -tiTCP:$$port -sTCP:LISTEN 2>/dev/null); \
	  if [ -n "$$pid" ]; then echo "Killing port $$port (pid $$pid)"; kill $$pid 2>/dev/null || true; fi; \
	done

# One Metro on 8081 — dev client (Bluetooth / native modules). Keep this terminal open.
mobile-start: mobile-metro-kill
	pnpm --filter @gumasta/mobile start:clear

# Clear manufacturing transactional data (keeps role logins) + seed 3-unit staging org
mfg-staging-reset:
	@test -f .env || (echo "Missing .env" && exit 1)
	psql "$$DATABASE_URL" -f infrastructure/local/mfg-staging-reset.sql

mfg-staging-seed:
	pnpm --filter @gumasta/database db:seed-mfg-staging

mfg-staging: mfg-staging-reset mfg-staging-seed
	@echo ""
	@echo "Staging ready → http://localhost:3100/manufacturing/login"

# Industry-isolated local Postgres DBs (gumasta_mfg / gumasta_cafe) — switch DATABASE_URL in .env
db-industry-status:
	bash scripts/local-industry-db.sh status

db-use-mfg:
	bash scripts/local-industry-db.sh switch mfg

db-use-cafe:
	bash scripts/local-industry-db.sh switch cafe

db-create-mfg:
	bash scripts/local-industry-db.sh create mfg

db-create-cafe:
	bash scripts/local-industry-db.sh create cafe

# One-shot local manufacturing test DB: migrations + UOMs + clean org + demo logins
mfg-dev-ready: mfg-migrate-apply
	@test -f .env || (echo "Missing .env" && exit 1)
	psql "$$DATABASE_URL" -f infrastructure/local/mfg-packaging-uoms.sql
	@if ! psql "$$DATABASE_URL" -t -A -c "SELECT 1 FROM manufacture.settings LIMIT 1" 2>/dev/null | grep -q 1; then \
		echo "No manufacturing tenant — running bootstrap..."; \
		pnpm --filter @gumasta/database db:seed-mfg-local-bootstrap; \
	fi
	@$(MAKE) mfg-staging
	@echo ""
	@echo "Local DB: $$DATABASE_URL"
	@echo "Owner: 9876543210 / 3210 — logout & login after this command"

# Production: deploy code + clear old mfg data + apply staging seed (cofoods.amoghnya.in)
mfg-prod-staging:
	bash scripts/mfg-prod-staging-remote.sh

# Start NestJS API in dev mode
dev:
	pnpm --filter @gumasta/api dev

# Quick health check against running API
health:
	@curl -sf http://localhost:3000/api/v1/health | python3 -m json.tool || echo "API not running. Start with: make dev"

# Diagnose common local dev issues (port conflicts, DB URL, API)
doctor:
	@echo "=== Gumasta local dev doctor ==="
	@echo ""
	@echo "DATABASE_URL (from .env):"
	@grep '^DATABASE_URL=' .env 2>/dev/null || echo "  (no .env — run: cp .env.example .env)"
	@echo ""
	@echo "Port 5432 (Homebrew Postgres often blocks Docker):"
	@lsof -nP -iTCP:5432 -sTCP:LISTEN 2>/dev/null | tail -n +2 || echo "  free"
	@echo ""
	@echo "Port 5433 (Docker Gumasta Postgres):"
	@lsof -nP -iTCP:5433 -sTCP:LISTEN 2>/dev/null | tail -n +2 || echo "  not listening — run: make up"
	@echo ""
	@echo "Docker CLI:"
	@command -v docker >/dev/null 2>&1 && docker --version || echo "  NOT FOUND — install Docker Desktop"
	@echo ""
	@echo "Docker containers:"
	@command -v docker >/dev/null 2>&1 && docker compose ps 2>/dev/null || echo "  (docker unavailable)"
	@echo ""
	@echo "API health:"
	@curl -sf http://localhost:3000/api/v1/health/live 2>/dev/null && echo "  API is up" || echo "  API not running — run: make dev"

# Run API smoke tests (login + key endpoints)
test-api:
	@chmod +x scripts/api-smoke-test.sh
	@./scripts/api-smoke-test.sh

# Phone: adb reverse + Metro dev client (8081). Keep terminal open; open Gumasta app on device.
mobile-dev: mobile-adb-reverse mobile-start

# Production APK (set EXPO_PUBLIC_API_HOST in apps/mobile/eas.json or .env.production.local)
mobile-apk:
	cd apps/mobile && pnpm exec eas build --platform android --profile production --local

# Refresh native Android icon/splash after changing apps/mobile/assets/app-icon.png
mobile-android-prebuild:
	cd apps/mobile && pnpm exec expo prebuild --platform android --clean

# Full first-time setup
setup: install up
	@echo "Waiting for PostgreSQL..."
	@sleep 5
	$(MAKE) db-setup
	@echo ""
	@echo "Setup complete! Run: make dev"
	@echo "Then open: http://localhost:3000/swagger"
