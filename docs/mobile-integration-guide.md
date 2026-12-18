# Gumasta — Mobile app integration (all industries)

One guide for **React Native / Expo** (and any HTTP client).  
Use with **Swagger**, **Postman collection**, and **`@gumasta/mobile-api`**.

---

## Quick links

| Resource | Path / URL |
|----------|------------|
| **Postman collection** | [`docs/postman/Gumasta-Mobile-API.postman_collection.json`](./postman/Gumasta-Mobile-API.postman_collection.json) |
| **Postman environment (local)** | [`docs/postman/Gumasta-Local.postman_environment.json`](./postman/Gumasta-Local.postman_environment.json) |
| **Postman environment (prod)** | [`docs/postman/Gumasta-Production.postman_environment.json`](./postman/Gumasta-Production.postman_environment.json) |
| **Swagger (live)** | https://api.gumasta.amoghnya.in/swagger |
| **OpenAPI JSON** | https://api.gumasta.amoghnya.in/swagger-json |
| **RN tenant field app (deep)** | [`react-native-tenant-app-flow.md`](./react-native-tenant-app-flow.md) |
| **RN platform / SuperAdmin** | [`react-native-platform-module.md`](./react-native-platform-module.md) |
| **Full auth + onboarding** | [`react-native-complete-flow.md`](./react-native-complete-flow.md) |
| **Expo app (run locally)** | [`../apps/mobile/README.md`](../apps/mobile/README.md) |
| **Shared TS client** | [`../packages/mobile-api/`](../packages/mobile-api/) |

---

## Base URLs

| App type | Base URL (local) | Base URL (production) |
|----------|------------------|------------------------|
| **ERP + Salon (RN default)** | `http://localhost:3000/api/v1` | `https://api.gumasta.amoghnya.in/api/v1` |
| **Ecommerce store admin** | `http://localhost:3000/api/admin` | `https://api.gumasta.amoghnya.in/api/admin` |
| **Ecommerce storefront (public)** | `http://localhost:3000/api` | `https://api.gumasta.amoghnya.in/api` |
| **Swagger** | `http://localhost:3000/swagger` | https://api.gumasta.amoghnya.in/swagger |
| **AI (OCR / voice)** | `http://localhost:8000` | (deploy separately) |

**Android emulator:** use `10.0.2.2` instead of `localhost`.  
**Physical device:** set `EXPO_PUBLIC_API_HOST` to your Mac LAN IP (see `apps/mobile/.env.example`).

---

## Auth (all tenant mobile apps)

### Login — mobile + MPIN (recommended for RN)

```http
POST /api/v1/auth/login/mobile
Content-Type: application/json

{ "mobile": "9100100001", "mpin": "1001" }
```

**Response:** unwrap `data.tokens.accessToken` (or nested `data.data.tokens` in some envelopes).

### Salon desk (same credentials, dedicated route)

```http
POST /api/v1/salon/auth/login
{ "mobile": "9000099999", "mpin": "2468" }
```

Returns `token` + `refreshToken` at top level (same JWT as ERP).

### Headers on every protected call

| Header | When |
|--------|------|
| `Authorization: Bearer <accessToken>` | Always (tenant + platform) |
| `x-tenant-id: <uuid>` | Platform user acting on a tenant only |
| `x-store-slug: drytuch` | Store admin / storefront tenant resolve |
| `x-salon-slug: glowspa` | Public salon booking |

Tenant users: **no** `x-tenant-id` — `tenantId` is inside JWT.

### Token refresh

```http
POST /api/v1/auth/refresh
{ "refreshToken": "<refresh>" }
```

### Profile (after login — read industry)

```http
GET /api/v1/auth/profile
Authorization: Bearer <token>
```

Use `user.tenant.industry.code` to switch app navigation (see table below).

---

## Demo logins by industry

| Industry code | Business | Mobile | MPIN | Primary API prefix |
|---------------|----------|--------|------|-------------------|
| `DISTRIBUTOR` | Ramesh Agro Agencies | `9100100001` | `1001` | `/api/v1/*` |
| `TRADER` | Sri Lakshmi Traders | `9100100002` | `1002` | `/api/v1/*` |
| `AGRICULTURAL_INPUTS` | Krishna Agri Inputs | `9100100003` | `1003` | `/api/v1/*` |
| `HARDWARE_SANITARY` | Venkat Hardware | `9100100004` | `1004` | `/api/v1/*` |
| `ECOMMERCE` | DryTuch (store admin) | `8282868389` | `1947` | `/api/admin/*` + optional ERP |
| `SPA_SALON` | GlowSpa | `9000099999` | `2468` | `/api/v1/salon/*` |
| Platform SuperAdmin | Gumasta | `admin@gumasta.com` | password | `/api/v1/*` + email login |

SuperAdmin: `POST /auth/login` with email/password (web + platform RN module).

---

## Industry → mobile app flows

### 1. Distributor / Trader / Agri / Hardware (ERP field app)

**Use when:** `industry.code` is `DISTRIBUTOR`, `TRADER`, `AGRICULTURAL_INPUTS`, `HARDWARE_SANITARY`.

| Screen | Method | Endpoint |
|--------|--------|----------|
| Login | POST | `/auth/login/mobile` |
| Home | GET | `/auth/profile`, `/inventory/stock/summary` |
| Items | GET | `/tenant-catalog/items` |
| Barcode | GET | `/tenant-catalog/items/barcode/:barcode` |
| Import from global catalog | GET + POST | `/catalog/global-products/search` → `/tenant-catalog/items/import` |
| Opening stock | POST | `/inventory/opening-stock` |
| Stock list | GET | `/inventory/stock` |
| Partners / customers | GET | `/partners?search=&type=CUSTOMER` |
| Counter / voice bill | POST | `/sales/invoices` |
| Fast movers | GET | `/sales/fast-movers?limit=20` |
| Purchase (OCR) | POST | `/purchases` (+ `/ai/*` optional) |
| Offline sync | GET | `/tenant-catalog/billing-index?since=` |

Full step-by-step: [`react-native-tenant-app-flow.md`](./react-native-tenant-app-flow.md).

---

### 2. Ecommerce (DryTuch — store admin mobile)

**Use when:** tenant is online store; admin manages products/orders.

Base: **`/api/admin`** (not `/api/v1`).

| Screen | Method | Endpoint |
|--------|--------|----------|
| Login | POST | `/api/admin/auth/login` |
| Dashboard | GET | `/api/admin/dashboard` |
| Products | GET/POST | `/api/admin/products` |
| Orders | GET | `/api/admin/orders` |
| Settings / Razorpay | GET/PUT | `/api/admin/settings` |

Headers: `Authorization` + `x-store-slug: drytuch` (or custom domain via `x-store-domain`).

Storefront (customer app, no auth): `/api/products`, `/api/orders`, `/api/store/config`.

---

### 3. Spa & Salon (GlowSpa)

**Use when:** `industry.code` is `SPA_SALON`.

Base: **`/api/v1/salon`**.

| Screen | Method | Endpoint |
|--------|--------|----------|
| Login | POST | `/salon/auth/login` |
| Front desk | GET | `/salon/dashboard` |
| Calendar | GET | `/salon/appointments?from=&to=` |
| Book / walk-in | POST | `/salon/appointments` |
| Service menu | GET/POST | `/salon/services` |
| Customer CMS | GET | `/salon/clients`, `/salon/clients/:id` |
| GST billing | POST | `/salon/invoices` |
| Business insights | GET | `/salon/insights` |
| Public booking (no auth) | GET/POST | `/salon/public/config?slug=`, `/salon/public/book` |

Masters (SAC for services): SuperAdmin `/api/v1/master/sac` — tenant reads via permissions `master.sac.read`.

---

## Response envelope

Most ERP routes return:

```json
{
  "success": true,
  "message": "Success",
  "data": { ... }
}
```

Always unwrap `data` in the client. Errors: `success: false`, HTTP 4xx/5xx, `message` field.

```typescript
// packages/mobile-api / apps/mobile pattern
const json = await res.json();
if (!res.ok || json.success === false) throw new Error(json.message);
return json.data ?? json;
```

---

## Suggested RN app architecture

```
Login (mobile+mpin)
    → GET /auth/profile
    → read industry.code
    → navigate:
         DISTRIBUTOR|TRADER|AGRI|HARDWARE  → ErpNavigator (catalog, stock, sales)
         ECOMMERCE                         → StoreAdminNavigator (/api/admin)
         SPA_SALON                         → SalonNavigator (/api/v1/salon)
         PLATFORM user                     → PlatformNavigator (tenants, industries)
```

Shared package: **`@gumasta/mobile-api`** — extend with `ErpApi`, `SalonApi`, `StoreAdminApi` services mirroring web clients.

---

## Run React Native app (Expo)

```bash
# Terminal 1 — API + DB
pnpm dev

# Terminal 2 — install deps once at repo root
pnpm install

# Terminal 3 — mobile
pnpm mobile:start
# Then: i = iOS simulator, a = Android emulator, scan QR = physical device
```

Physical device: copy `apps/mobile/.env.example` → `apps/mobile/.env` and set `EXPO_PUBLIC_API_HOST=192.168.x.x`.

Production API from device:

```env
EXPO_PUBLIC_API_HOST=api.gumasta.amoghnya.in
EXPO_PUBLIC_API_HTTPS=true
```

(Requires small config change in `apps/mobile/src/config.ts` if HTTPS — see mobile README.)

---

## Postman — how to import

1. Open Postman → **Import** → select `docs/postman/Gumasta-Mobile-API.postman_collection.json`
2. Import environment: `Gumasta-Local` or `Gumasta-Production`
3. Run folder **0. Auth → Login (Distributor)** — token auto-saves to `accessToken`
4. Run other folders; they use `{{baseUrl}}` and `{{accessToken}}`

---

## Checklist for new industry mobile app

1. SuperAdmin creates industry + enables modules (`salon`, `storefront`, etc.)
2. Seed or create tenant + admin user (mobile + MPIN)
3. Pick API prefix (`/api/v1`, `/api/v1/salon`, `/api/admin`)
4. Add Swagger tag + screen map in `apps/api/src/swagger/swagger.config.ts`
5. Add Postman folder + section in this doc
6. Extend `@gumasta/mobile-api` + RN navigator branch on `industry.code`

---

## Support

- **Swagger:** try endpoint → Authorize with Bearer token
- **Health:** `GET /api/v1/health/live` (no auth)
- **Seeds:** `pnpm db:seed`, `pnpm db:seed-glowspa`, `pnpm db:seed-drytuch-store`
