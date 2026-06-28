# Gumasta AI ERP

> Traditional Business Knowledge + Artificial Intelligence

Enterprise Multi-Tenant AI ERP Platform built with NestJS, Prisma, PostgreSQL.

## Quick Start (macOS Local)

Full guide: [docs/local-dev-setup.md](docs/local-dev-setup.md)

### Prerequisites

- Docker Desktop
- Node.js 20+
- pnpm 9+

### One-Command Setup

```bash
cp .env.example .env
make setup        # install + docker up + db seed
make dev          # start API
```

### Manual Setup

```bash
cp .env.example .env
make install
make up           # PostgreSQL 17, Redis, MinIO, pgAdmin, Redis Commander
make db-setup     # prisma generate + push + seed
make dev
```

### Makefile Commands

| Command | Description |
|---------|-------------|
| `make up` | Start Docker stack |
| `make down` | Stop stack |
| `make logs` | Follow logs |
| `make reset` | Wipe volumes + restart |
| `make health` | Check API health |

### Default Super Admin

- Email: `admin@gumasta.com`
- Password: `SuperAdmin@123`

### Local Service URLs

| Service | URL |
|---------|-----|
| API | http://localhost:3000/api/v1 |
| Swagger | http://localhost:3000/swagger |
| Health | http://localhost:3000/api/v1/health |
| MinIO Console | http://localhost:9001 |
| pgAdmin | http://localhost:5050 |
| Redis Commander | http://localhost:8081 |

### Database

```
postgresql://postgres:postgres@localhost:5432/gumasta
```

## Monorepo Structure

```
gumasta-platform/
├── docker-compose.yml     # Local dev stack (make up)
├── Makefile
├── apps/
│   ├── api/               # NestJS API (active)
│   └── ai-service/        # FastAPI placeholder (Phase 9+)
├── packages/
│   ├── database/          # Prisma schema + client
│   ├── common/            # Shared constants & utilities
│   ├── types/             # Shared TypeScript types
│   └── ui/                # Shared UI (Phase 2)
├── infrastructure/docker/ # init-schemas.sql
└── docs/                  # Architecture & setup guides
```

## Phase 1 Modules (Complete)

- Auth (JWT + Refresh Token)
- RBAC (Permission-based)
- Tenant (Tenant → Business Unit → Branch → Warehouse)
- Subscription (Plans + Features)
- Industry (Dynamic fields & modules)

## Phase 2 Modules (Complete)

- **Brands** — `/master/brands`
- **Categories** — `/master/categories` (recursive tree)
- **UOM** — `/master/uom` + conversion engine
- **GST** — `/master/gst`
- **HSN** — `/master/hsn`
- **Global Product Catalog** — `/catalog/global-products` + search + approval

See [docs/phase2-api-examples.md](docs/phase2-api-examples.md) for API examples.

## Phase 3 Modules (Complete)

- **Business Partners** — single `BusinessPartner` entity with multi-role support
- **Addresses & Contacts** — nested partner data
- **Territory** — State → District → Mandal
- **Routes** — tenant-scoped sales routes
- **Tags** — VIP, Premium Dealer, etc.
- **Search & Quick Filters** — customers, vendors, over_credit, etc.
- **Duplicate Prevention** — GSTIN, mobile, legal name per tenant

See [docs/phase3-api-examples.md](docs/phase3-api-examples.md) for API examples.

## Tech Stack

NestJS · TypeScript · Prisma · PostgreSQL · Redis · BullMQ · Swagger
