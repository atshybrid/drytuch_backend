.PHONY: up down logs reset status health install db-setup db-setup-local dev doctor test-api mobile-dev require_docker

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

# Start Expo mobile app (platform module)
mobile-dev:
	pnpm --filter @gumasta/mobile start

# Full first-time setup
setup: install up
	@echo "Waiting for PostgreSQL..."
	@sleep 5
	$(MAKE) db-setup
	@echo ""
	@echo "Setup complete! Run: make dev"
	@echo "Then open: http://localhost:3000/swagger"
