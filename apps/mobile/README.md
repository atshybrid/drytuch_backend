# Gumasta Mobile — Expo React Native

Industry tenant apps + platform module. Uses **`@gumasta/mobile-api`** workspace package.

## Docs & API collection

| Resource | Location |
|----------|----------|
| **All industries integration guide** | [`../../docs/mobile-integration-guide.md`](../../docs/mobile-integration-guide.md) |
| **Postman collection** | [`../../docs/postman/Gumasta-Mobile-API.postman_collection.json`](../../docs/postman/Gumasta-Mobile-API.postman_collection.json) |
| **Swagger (prod)** | https://api.gumasta.amoghnya.in/swagger |
| **OpenAPI JSON** | https://api.gumasta.amoghnya.in/swagger-json |
| **Field app deep dive** | [`../../docs/react-native-tenant-app-flow.md`](../../docs/react-native-tenant-app-flow.md) |

---

## Run locally (from repo root)

```bash
# Terminal 1 — API (port 3000)
pnpm dev

# Terminal 2 — Expo
pnpm mobile:start
```

Then in Expo CLI: **`i`** = iOS simulator · **`a`** = Android emulator · **QR** = physical phone (Expo Go).

Or from this folder:

```bash
cd apps/mobile
pnpm start
```

First time: run `pnpm install` at **repo root** (monorepo workspace).

---

## Device / emulator API URL

| Target | Config |
|--------|--------|
| iOS Simulator | `localhost:3000` (default) |
| Android Emulator | auto `10.0.2.2:3000` |
| Physical phone | `apps/mobile/.env` → `EXPO_PUBLIC_API_HOST=192.168.x.x` (Mac LAN IP) |
| Production API | `EXPO_PUBLIC_API_HOST=api.gumasta.amoghnya.in` + `EXPO_PUBLIC_API_HTTPS=true` |

Copy `.env.example` → `.env` and edit.

---

## Demo logins (mobile + MPIN)

| App | Mobile | MPIN | API base |
|-----|--------|------|----------|
| Distributor | 9100100001 | 1001 | `/api/v1` |
| Trader | 9100100002 | 1002 | `/api/v1` |
| Agri | 9100100003 | 1003 | `/api/v1` |
| Hardware | 9100100004 | 1004 | `/api/v1` |
| DryTuch admin | 8282868389 | 1947 | `/api/admin` |
| GlowSpa salon | 9000099999 | 2468 | `/api/v1/salon` |

After login, read **`industry.code`** from profile and open the right navigator (ERP / Store / Salon).

---

## Current screens (by industry)

| Mode | Tabs | APIs |
|------|------|------|
| **ERP** (Distributor, Trader, Agri, Hardware) | Home · Catalog · Partners · Account | `/inventory`, `/tenant-catalog`, `/partners` |
| **Salon** (GlowSpa) | Desk · Calendar · Clients · Billing · Account | `/salon/*` |
| **Store** (DryTuch) | Dashboard · Products · Orders · Account | `/api/admin/*` |
| **Platform** (SuperAdmin) | Tenants · Account | `/tenants`, `/auth/login` |

Login screen supports **mobile + MPIN** (tenant) and **email + password** (platform admin). Demo chips pre-fill credentials.

## File structure

```
apps/mobile/
  App.tsx
  src/
    config.ts              # API_BASE_URL, store slug
    lib/api.ts             # ApiClient + SecureStore + Erp/Salon/Store APIs
    lib/auth-context.tsx   # Login, theme by industry
    lib/industry.ts        # getAppMode(), demo accounts
    navigation/            # AppNavigator, Erp/Salon/Store/Platform tabs
    screens/
      auth/LoginScreen.tsx
      erp/                 # Home, Catalog, Partners
      salon/               # Desk, Calendar, Clients, Billing
      store/               # Dashboard, Products, Orders
      shared/ProfileScreen.tsx
packages/mobile-api/       # Shared HTTP client for RN apps
```
