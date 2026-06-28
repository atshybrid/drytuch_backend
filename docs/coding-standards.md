# Gumasta AI ERP - Coding Standards

## Architecture

- **Modular Monolith** in `apps/api` with clean separation per domain module
- **Repository Pattern** — all database access through `repositories/` layer
- **Service Layer** — business logic only, no direct Prisma in controllers
- **DTO Validation** — `class-validator` on all request bodies

## Folder Structure (per module)

```
modules/{name}/
├── {name}.module.ts
├── {name}.controller.ts
├── {name}.service.ts
├── repositories/
│   └── {name}.repository.ts
└── dto/
    └── {name}.dto.ts
```

## API Standards

- Base path: `/api/v1`
- Response format:
  ```json
  { "success": true, "message": "...", "data": {}, "meta": {} }
  ```
- UUID primary keys everywhere
- Soft delete via `deletedAt` — never hard delete business records
- Audit columns: `createdAt`, `updatedAt`, `createdBy`, `updatedBy`

## RBAC

- Permission format: `{module}.{entity}.{action}`
- Never check roles in code — always check permissions
- Use `@RequirePermissions('sales.invoice.create')` decorator

## Multi-Tenant

Every business table must include:
- `tenantId` (required)
- `businessUnitId` (where applicable)
- `branchId` (where applicable)

Pass tenant context via headers:
- `x-tenant-id`
- `x-business-unit-id`
- `x-branch-id`

## Database

- PostgreSQL with schema separation (`identity`, `master`, `subscription`, etc.)
- Prisma ORM with `@@schema()` annotation
- Migrations via `pnpm db:migrate`

## TypeScript

- Strict mode enabled
- No `any` types
- Shared types in `@gumasta/types`
- Shared constants in `@gumasta/common`

## Naming Conventions

| Item | Convention | Example |
|------|-----------|---------|
| Files | kebab-case | `tenant.service.ts` |
| Classes | PascalCase | `TenantService` |
| DB tables | snake_case | `business_units` |
| API routes | kebab-case | `/business-units` |
| Permissions | dot.notation | `tenant.create` |
| Enums | SCREAMING_SNAKE | `EntityStatus.ACTIVE` |

## Git Commit Format

```
feat(module): description
fix(module): description
chore: description
```

## Phase Build Order

1. Identity + RBAC + Tenant + Subscription + Industry
2. Global Masters + Product Catalog
3. Business Partners
4. Inventory + Stock Ledger
5. Purchase → Sales → Finance → Route → OCR → AI
