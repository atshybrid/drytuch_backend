# React Native — Platform Module Integration

Step-by-step API flow for the **Platform Module** (Phase 1): Auth, Tenant, Industry, Subscription, Health.

Shared client package: `@gumasta/mobile-api`  
Types: `@gumasta/types`

---

## Platform module scope

| Module | APIs | RN screens |
|--------|------|------------|
| Health | `/health/live` | Splash / connectivity check |
| Auth | login, refresh, logout, profile | Login, Profile |
| Industry | list industries | Tenant create dropdown |
| Subscription | list plans (public) | Pricing / onboarding |
| Tenant | CRUD + hierarchy | Tenant list, create, detail |
| Business Unit | under tenant | Setup wizard step 2 |
| Branch | under tenant | Setup wizard step 3 |

**Later phases** (not in this doc): Masters, Catalog, Partners, Inventory.

---

## App navigation flow

```mermaid
flowchart TD
  A[Splash] -->|GET /health/live| B{API up?}
  B -->|No| C[Offline screen]
  B -->|Yes| D{Token in SecureStore?}
  D -->|No| E[Login]
  D -->|Yes| F[GET /auth/profile]
  F -->|401| E
  F -->|OK| G{userType?}
  G -->|PLATFORM| H[Platform Home]
  G -->|TENANT| I[Tenant Home]
  H --> J[Tenant List]
  J --> K[Create Tenant Wizard]
  K --> K1[Step1: Tenant info]
  K1 --> K2[Step2: Business Unit]
  K2 --> K3[Step3: Branch]
```

---

## Step 0 — RN project setup

### Create Expo app (recommended)

```bash
cd apps
npx create-expo-app@latest mobile --template blank-typescript
cd mobile
pnpm add expo-secure-store @react-navigation/native @react-navigation/native-stack
pnpm add @gumasta/mobile-api @gumasta/types
```

### API base URL

| Environment | URL |
|-------------|-----|
| iOS Simulator | `http://localhost:3000/api/v1` |
| Android Emulator | `http://10.0.2.2:3000/api/v1` |
| Physical device | `http://YOUR_MAC_IP:3000/api/v1` |

```typescript
// apps/mobile/src/config.ts
export const API_BASE_URL = __DEV__
  ? 'http://localhost:3000/api/v1' // change for Android/device
  : 'https://api.gumasta.com/api/v1';
```

---

## Step 1 — Wire API client

```typescript
// apps/mobile/src/lib/api.ts
import * as SecureStore from 'expo-secure-store';
import { ApiClient, PlatformApi, SessionStorage } from '@gumasta/mobile-api';
import { API_BASE_URL } from '../config';

const KEYS = {
  access: 'gumasta_access_token',
  refresh: 'gumasta_refresh_token',
  tenant: 'gumasta_selected_tenant',
};

const storage: SessionStorage = {
  getAccessToken: () => SecureStore.getItemAsync(KEYS.access),
  setAccessToken: (t) => SecureStore.setItemAsync(KEYS.access, t),
  getRefreshToken: () => SecureStore.getItemAsync(KEYS.refresh),
  setRefreshToken: (t) => SecureStore.setItemAsync(KEYS.refresh, t),
  clear: async () => {
    await SecureStore.deleteItemAsync(KEYS.access);
    await SecureStore.deleteItemAsync(KEYS.refresh);
    await SecureStore.deleteItemAsync(KEYS.tenant);
  },
  getSelectedTenantId: () => SecureStore.getItemAsync(KEYS.tenant),
  setSelectedTenantId: (id) =>
    id ? SecureStore.setItemAsync(KEYS.tenant, id) : SecureStore.deleteItemAsync(KEYS.tenant),
};

export const apiClient = new ApiClient({
  baseUrl: API_BASE_URL,
  storage,
  onUnauthorized: () => {
    // navigate to Login screen
  },
});

export const platformApi = new PlatformApi(apiClient);
```

---

## Step 2 — Screen-by-screen API flow

### Screen 1: Splash

**API:** `GET /health/live` (no auth)

```typescript
const res = await platformApi.healthLive();
// res.data.status === 'ok' → continue
```

---

### Screen 2: Login

**API:** `POST /auth/login`

```typescript
const res = await platformApi.login({
  email: 'admin@gumasta.com',
  password: 'SuperAdmin@123',
});

const loginData = (res.data as { data: LoginResult }).data;
await storage.setAccessToken(loginData.tokens.accessToken);
await storage.setRefreshToken(loginData.tokens.refreshToken);

const user = loginData.user;
// user.userType === 'PLATFORM' | 'TENANT'
// user.permissions → hide/show menu items
```

**Dev credentials**

| Email | Password | Type |
|-------|----------|------|
| `admin@gumasta.com` | `SuperAdmin@123` | PLATFORM |

---

### Screen 3: Profile (session restore)

**API:** `GET /auth/profile`

```typescript
const res = await platformApi.profile();
const profile = (res.data as { data: AuthenticatedUser }).data;
```

Call on app start if tokens exist.

---

### Screen 4: Platform Home — Tenant list

**API:** `GET /tenants?page=1&limit=20&search=`

```typescript
const res = await platformApi.listTenants({ page: 1, limit: 20, search });
const { data: tenants, meta } = res.data as Paginated<Tenant>;
```

**Permission:** `tenant.read`

---

### Screen 5: Create Tenant — Step 1 (form)

**Pre-load dropdown:** `GET /industries`

```typescript
const industries = await platformApi.listIndustries();
```

**Submit:** `POST /tenants`

**No GST (small business):**

```typescript
await platformApi.createTenant({
  industryId: selectedIndustryId,
  businessName: 'Nishchat Agarbatti',
  hasGst: false,
  mobile: '9502337775',
  email: 'add@gmail.com',
});
```

**With GST:**

```typescript
await platformApi.createTenant({
  industryId: selectedIndustryId,
  businessName: 'Nishchat Agarbatti',
  hasGst: true,
  gstin: '37AABCR1234A1Z5',
  pan: 'AABCR1234A',
  mobile: '9502337775',
  email: 'add@gmail.com',
});
```

Save response `id` → `tenantId` for next steps.

**Permission:** `tenant.create`

---

### Screen 6: Create Tenant — Step 2 (Business Unit)

**API:** `POST /tenants/{tenantId}/business-units`

```typescript
const res = await platformApi.createBusinessUnit(tenantId, {
  name: 'Main Business',
  code: 'MAIN',
});
const businessUnitId = (res.data as { id: string }).id;
```

---

### Screen 7: Create Tenant — Step 3 (Branch)

**API:** `POST /tenants/{tenantId}/branches`

```typescript
await platformApi.createBranch(tenantId, {
  businessUnitId,
  name: 'Rajampet Shop',
  code: 'RJP-01',
  address: 'Main Road',
  city: 'Rajampet',
  state: 'Andhra Pradesh',
  pincode: '516115',
});
```

---

### Screen 8: Tenant detail

| Action | API |
|--------|-----|
| Tenant info | `GET /tenants/{id}` |
| Business units | `GET /tenants/{id}/business-units` |
| Branches | `GET /tenants/{id}/branches` |

```typescript
await storage.setSelectedTenantId(tenantId); // for partner APIs later
```

---

### Screen 9: Subscription plans (optional onboarding)

**API:** `GET /subscriptions/plans` (public, no login)

```typescript
const plans = await platformApi.listPlans();
```

Show before or after tenant creation.

---

## Step 3 — Headers cheat sheet

| Header | When |
|--------|------|
| `Authorization: Bearer <token>` | All protected APIs (auto in `ApiClient`) |
| `x-tenant-id` | Partner/Catalog APIs when PLATFORM user acts on a tenant |
| `x-business-unit-id` | Optional scope |
| `x-branch-id` | Optional scope |

`ApiClient` auto-attaches `x-tenant-id` from `SessionStorage.getSelectedTenantId()`.

---

## Step 4 — Response format

All APIs return:

```json
{
  "success": true,
  "message": "Success",
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 5, "totalPages": 1 }
}
```

Login nested shape:

```json
{
  "success": true,
  "data": {
    "message": "Login successful",
    "data": {
      "user": { ... },
      "tokens": { "accessToken": "...", "refreshToken": "...", "expiresIn": 900 }
    }
  }
}
```

Errors:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": ["gstin must match ..."]
}
```

---

## Step 5 — Client-side permissions

Never trust UI alone — backend enforces RBAC. Use permissions for menu visibility:

```typescript
function can(user: AuthenticatedUser, permission: string) {
  return user.permissions.includes(permission);
}

// Examples
can(user, 'tenant.create');  // show Create Tenant button
can(user, 'tenant.read');    // show Tenant list
```

---

## Step 6 — Build order for RN app

```
Week 1 — Platform module (this doc)
  ✅ Splash + Health
  ✅ Login + SecureStore + Refresh
  ✅ Profile
  ✅ Tenant list + create (hasGst flow)
  ✅ Business unit + branch wizard

Week 2 — Tenant user flow
  → Tenant login (separate user)
  → Select branch context

Week 3 — Masters + Catalog
  → Products, brands, categories

Week 4 — Partners
  → x-tenant-id required
```

---

## Quick test (backend)

```bash
make test-api
```

---

## Monorepo build

```bash
pnpm install
pnpm --filter @gumasta/mobile-api build
```

---

## Next: create `apps/mobile`?

Say **"mobile app scaffold chey"** to generate Expo app with Login + Tenant list screens wired to `@gumasta/mobile-api`.
