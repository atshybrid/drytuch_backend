# Local Development Setup — macOS

Build the complete Gumasta AI ERP foundation on your MacBook. **No cloud required** for the first 2–3 months.

---

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Docker Desktop | Latest | [docker.com](https://www.docker.com/products/docker-desktop/) |
| Node.js | 20+ | `brew install node@20` |
| pnpm | 9+ | `corepack enable && corepack prepare pnpm@9.12.0 --activate` |
| Python 3 | 3.11+ | `brew install python` (for AI service later) |
| Make | — | Pre-installed on macOS |

---

## Step 1 — Clone & Install

```bash
cd /path/to/Gumasta_Backend
cp .env.example .env
make install
```

---

## Step 2 — Start Docker Stack

```bash
make up
```

This starts:

| Service | URL | Credentials |
|---------|-----|-------------|
| PostgreSQL 17 | `localhost:5433` | `postgres` / `postgres` |
| Redis | `localhost:6379` | — |
| MinIO API | http://localhost:9000 | `minioadmin` / `minioadmin` |
| MinIO Console | http://localhost:9001 | `minioadmin` / `minioadmin` |
| pgAdmin | http://localhost:5050 | `admin@gumasta.local` / `admin` |
| Redis Commander | http://localhost:8081 | — |

Verify containers:

```bash
make status
```

---

## Step 3 — Database Setup

```bash
make db-setup
```

Runs: `prisma generate` → `prisma db push` → `seed`

**DATABASE_URL:**

```
postgresql://postgres:postgres@localhost:5433/gumasta
```

> **macOS note:** Port `5433` avoids conflict with Homebrew PostgreSQL, which often runs on `5432`. If you see `User postgres was denied access`, run `make doctor` — you are likely hitting the wrong Postgres instance.

---

## Step 4 — Start API

```bash
make dev
```

| Endpoint | URL |
|----------|-----|
| API | http://localhost:3000/api/v1 |
| Swagger | http://localhost:3000/swagger |
| Health (full) | http://localhost:3000/api/v1/health |
| Liveness | http://localhost:3000/api/v1/health/live |
| Readiness | http://localhost:3000/api/v1/health/ready |

Quick check:

```bash
make health
```

Expected health response:

```json
{
  "status": "healthy",
  "services": {
    "database": { "status": "ok", "latencyMs": 2 },
    "redis": { "status": "ok", "latencyMs": 1 },
    "minio": { "status": "ok", "latencyMs": 5 },
    "api": { "status": "ok" }
  }
}
```

---

## Step 5 — Login

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@gumasta.com","password":"SuperAdmin@123"}'
```

---

## pgAdmin — Connect to PostgreSQL

1. Open http://localhost:5050
2. Login: `admin@gumasta.local` / `admin`
3. Add Server:
   - Name: `Gumasta Local`
   - Host: `host.docker.internal` (or `postgres` if using Docker network)
   - Port: `5432` (inside Docker network; host tools use `localhost:5433`)
   - Username: `postgres`
   - Password: `postgres`
   - Database: `gumasta`

---

## Makefile Commands

| Command | Description |
|---------|-------------|
| `make up` | Start all Docker services |
| `make down` | Stop services (keep data) |
| `make logs` | Follow all container logs |
| `make reset` | Delete volumes + fresh start |
| `make status` | Container status |
| `make install` | `pnpm install` |
| `make db-setup` | Prisma generate + push + seed |
| `make dev` | Start NestJS API |
| `make health` | Curl API health endpoint |
| `make doctor` | Check ports, Docker, DATABASE_URL, API |
| `make setup` | Full first-time setup |

---

## API Keys — Development Stage

### Mandatory: NONE

PostgreSQL + Redis + MinIO + NestJS + Prisma is enough.

### Optional (add when needed)

| Service | Key | When |
|---------|-----|------|
| Gemini | `GEMINI_API_KEY` | OCR structured extraction (Phase 9) |
| OpenAI | `OPENAI_API_KEY` | Optional alternative |
| Resend | `RESEND_API_KEY` | Email notifications |
| Google Maps | `GOOGLE_MAPS_API_KEY` | Route mapping (future) |

### Free & Local (no API key)

| Tool | Use |
|------|-----|
| PaddleOCR | Invoice OCR |
| Whisper | Voice commands |

---

## Project Structure

```
Gumasta_Backend/
├── docker-compose.yml      # Local stack (this guide)
├── Makefile                # make up / down / logs / reset
├── .env.example
├── apps/
│   ├── api/                # NestJS API (active)
│   └── ai-service/         # FastAPI placeholder (Phase 9+)
├── packages/
│   └── database/           # Prisma schema
└── infrastructure/docker/
    └── init-schemas.sql    # PostgreSQL schemas
```

---

## Troubleshooting

### `User postgres was denied access` (Prisma P1010)

Your API is connecting to the **wrong** PostgreSQL — usually Homebrew Postgres on `5432` instead of Docker on `5433`.

```bash
make doctor
make reset
make db-setup
make dev
```

Ensure `.env` has:

```
POSTGRES_PORT=5433
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/gumasta
```

### Port already in use

```bash
lsof -i :5432   # Homebrew / system PostgreSQL
lsof -i :5433   # Gumasta Docker PostgreSQL
lsof -i :6379   # Redis
```

Stop conflicting services or change `POSTGRES_PORT` in `.env`.

### Fresh database

```bash
make reset
make db-setup
```

### Docker not installed

Use Homebrew PostgreSQL instead (you already have it on port 5432):

```bash
make db-setup-local
```

Then set in `.env`:

```
DATABASE_URL=postgresql://YOUR_MAC_USERNAME@localhost:5432/gumasta
```

Or install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and use `make reset && make db-setup`.

### Docker not running

Open Docker Desktop and wait until the whale icon is steady, then `make up`.

### Health shows degraded

```bash
make status
make logs
```

Ensure all containers show `healthy` before `make db-setup`.

---

## Build Order (Do Not Skip)

```
✅ Docker + NestJS + Prisma
✅ Auth + RBAC + Tenant
✅ Global Masters + Product Catalog
✅ Business Partners
→ Inventory + Stock Ledger   ← NEXT (most critical)
→ Purchase
→ OCR + Gemini               ← After inventory is solid
```

**Biggest risk is wrong Stock Ledger design — not missing AI.**
